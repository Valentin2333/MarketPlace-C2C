import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { pool } from "../src/db/pool.js";
import {
  resetDatabase,
  registerTestUser,
  ensureTestCategory,
  type TestUser,
} from "./helpers.js";

const auth = (user: TestUser) => ({
  Authorization: `Bearer ${user.accessToken}`,
});

describe("Reviews", () => {
  let seller: TestUser;
  let buyer: TestUser;
  let listingId: string;
  let saleId: string;

  async function startSale() {
    await request(app)
      .post(`/messages/${listingId}/${seller.id}`)
      .set(auth(buyer))
      .send({ body: "Is it available?" });
    await request(app)
      .post(`/messages/${listingId}/${buyer.id}`)
      .set(auth(seller))
      .send({ body: "Yes" });
    const res = await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    return res.body.sale.id as string;
  }

  function review(user: TestUser, body: object) {
    return request(app).put(`/reviews/sale/${saleId}`).set(auth(user)).send(body);
  }

  beforeEach(async () => {
    await resetDatabase();
    const categoryId = await ensureTestCategory();
    seller = await registerTestUser({ name: "Seller" });
    buyer = await registerTestUser({ name: "Buyer" });
    const created = await request(app).post("/listings").set(auth(seller)).send({
      title: "Road bike",
      description: "Good condition",
      price: 300,
      city: "Sofia",
      categoryId,
    });
    listingId = created.body.id;
    saleId = await startSale();
  });

  async function confirm() {
    await request(app)
      .post(`/listings/${listingId}/sale/confirm`)
      .set(auth(buyer));
  }

  it("only allows reviews after the buyer confirms the sale", async () => {
    const early = await review(buyer, { rating: 5 });
    expect(early.status).toBe(403);

    await confirm();
    const stranger = await registerTestUser();
    const notParticipant = await review(stranger, { rating: 1 });
    expect(notParticipant.status).toBe(404);

    const ok = await review(buyer, { rating: 5 });
    expect(ok.status).toBe(201);
  });

  it("validates rating and comment", async () => {
    await confirm();
    expect((await review(buyer, { rating: 6 })).status).toBe(400);
    expect((await review(buyer, { rating: 4.5 })).status).toBe(400);
    expect(
      (await review(buyer, { rating: 4, comment: "x".repeat(1001) })).status,
    ).toBe(400);
  });

  it("keeps a review hidden until the other side reviews back", async () => {
    await confirm();

    const first = await review(buyer, { rating: 2, comment: "Late" });
    expect(first.body.review.isPublic).toBe(false);

    const edited = await review(buyer, { rating: 4, comment: "Fine" });
    expect(edited.status).toBe(200);

    const hidden = await request(app).get(`/reviews/user/${seller.id}`);
    expect(hidden.body.total).toBe(0);

    const back = await review(seller, { rating: 5 });
    expect(back.status).toBe(201);

    const visible = await request(app).get(`/reviews/user/${seller.id}`);
    expect(visible.body.total).toBe(1);
    expect(visible.body.reviews[0]).toMatchObject({
      rating: 4,
      comment: "Fine",
      role: "seller",
      listingTitle: "Road bike",
      reviewer: { id: buyer.id, name: "Buyer" },
    });

    const profile = await request(app).get(`/users/${seller.id}`);
    expect(profile.body.stats).toEqual({
      asSeller: { count: 1, average: 4 },
      asBuyer: { count: 0, average: null },
      soldCount: 1,
    });

    const buyerReviews = await request(app).get(
      `/reviews/user/${buyer.id}?role=buyer`,
    );
    expect(buyerReviews.body.reviews[0].rating).toBe(5);
  });

  it("locks a review once it is public", async () => {
    await confirm();
    await review(buyer, { rating: 4 });
    await review(seller, { rating: 5 });

    expect((await review(buyer, { rating: 1 })).status).toBe(409);
    const del = await request(app)
      .delete(`/reviews/sale/${saleId}`)
      .set(auth(buyer));
    expect(del.status).toBe(409);

    const mine = await request(app)
      .get(`/reviews/sale/${saleId}/mine`)
      .set(auth(buyer));
    expect(mine.body).toMatchObject({
      review: { rating: 4, isPublic: true },
      reviewedUserId: seller.id,
      role: "seller",
      canEdit: false,
    });
  });

  it("lets the author delete a hidden review", async () => {
    await confirm();
    await review(buyer, { rating: 1 });

    const del = await request(app)
      .delete(`/reviews/sale/${saleId}`)
      .set(auth(buyer));
    expect(del.status).toBe(204);

    const mine = await request(app)
      .get(`/reviews/sale/${saleId}/mine`)
      .set(auth(buyer));
    expect(mine.body.review).toBeNull();
    expect(mine.body.canEdit).toBe(true);
  });

  it("closes reviews 30 days after the sale and publishes the hidden ones", async () => {
    await confirm();
    await review(buyer, { rating: 3 });

    await pool.query(
      "UPDATE listing_sales SET responded_at = now() - interval '31 days'",
    );
    await pool.query(
      "UPDATE reviews SET window_ends_at = now() - interval '1 day'",
    );

    expect((await review(seller, { rating: 5 })).status).toBe(403);
    const visible = await request(app).get(`/reviews/user/${seller.id}`);
    expect(visible.body.total).toBe(1);
  });

  it("still allows reviews after the listing is deleted", async () => {
    await confirm();
    await request(app).delete(`/listings/${listingId}`).set(auth(seller));

    const res = await review(buyer, { rating: 5 });
    expect(res.status).toBe(201);
    await review(seller, { rating: 5 });

    const visible = await request(app).get(`/reviews/user/${seller.id}`);
    expect(visible.body.reviews[0]).toMatchObject({
      listingId: null,
      listingTitle: "Road bike",
    });
  });

  it("shows seller stats on the listing detail", async () => {
    await confirm();
    await review(buyer, { rating: 5 });
    await review(seller, { rating: 4 });

    const detail = await request(app).get(`/listings/${listingId}`);
    expect(detail.body.sellerStats.asSeller).toEqual({ count: 1, average: 5 });
  });
});
