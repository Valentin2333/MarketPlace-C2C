import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import { pool } from "../src/db/pool.js";
import { runSoldListingCleanup } from "../src/sales/expiry.js";
import {
  resetDatabase,
  registerTestUser,
  ensureTestCategory,
  type TestUser,
} from "./helpers.js";

const auth = (user: TestUser) => ({
  Authorization: `Bearer ${user.accessToken}`,
});

async function createListing(seller: TestUser, categoryId: number) {
  const res = await request(app).post("/listings").set(auth(seller)).send({
    title: "Road bike",
    description: "Good condition",
    price: 300,
    city: "Sofia",
    categoryId,
  });
  return res.body.id as string;
}

async function chat(listingId: string, a: TestUser, b: TestUser) {
  await request(app)
    .post(`/messages/${listingId}/${b.id}`)
    .set(auth(a))
    .send({ body: "Is it available?" });
  await request(app)
    .post(`/messages/${listingId}/${a.id}`)
    .set(auth(b))
    .send({ body: "Yes" });
}

async function listingStatus(listingId: string) {
  const res = await request(app).get(`/listings/${listingId}`);
  return res.body.listing.status as string;
}

describe("Sales", () => {
  let categoryId: number;
  let seller: TestUser;
  let buyer: TestUser;
  let listingId: string;

  beforeEach(async () => {
    await resetDatabase();
    categoryId = await ensureTestCategory();
    seller = await registerTestUser();
    buyer = await registerTestUser();
    listingId = await createListing(seller, categoryId);
  });

  it("only lists people who messaged both ways as buyer candidates", async () => {
    const lurker = await registerTestUser();
    await chat(listingId, buyer, seller);
    await request(app)
      .post(`/messages/${listingId}/${seller.id}`)
      .set(auth(lurker))
      .send({ body: "Hello?" });

    const res = await request(app)
      .get(`/listings/${listingId}/buyer-candidates`)
      .set(auth(seller));
    expect(res.status).toBe(200);
    expect(res.body.candidates.map((c: { id: string }) => c.id)).toEqual([
      buyer.id,
    ]);

    const forbidden = await request(app)
      .get(`/listings/${listingId}/buyer-candidates`)
      .set(auth(buyer));
    expect(forbidden.status).toBe(403);
  });

  it("rejects a buyer without a two-way conversation", async () => {
    const res = await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    expect(res.status).toBe(400);
    expect(await listingStatus(listingId)).toBe("active");
  });

  it("reserves the listing and marks it sold when the buyer confirms", async () => {
    await chat(listingId, buyer, seller);

    const requested = await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    expect(requested.status).toBe(201);
    expect(requested.body.sale.status).toBe("pending");
    expect(await listingStatus(listingId)).toBe("reserved");

    const buyerView = await request(app)
      .get(`/listings/${listingId}/sale`)
      .set(auth(buyer));
    expect(buyerView.body.sale.status).toBe("pending");

    const stranger = await registerTestUser();
    const notMine = await request(app)
      .post(`/listings/${listingId}/sale/confirm`)
      .set(auth(stranger));
    expect(notMine.status).toBe(404);

    const confirmed = await request(app)
      .post(`/listings/${listingId}/sale/confirm`)
      .set(auth(buyer));
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.sale.status).toBe("confirmed");
    expect(confirmed.body.sale.respondedAt).toBeTruthy();
    expect(await listingStatus(listingId)).toBe("sold");
  });

  async function confirmSale() {
    await chat(listingId, buyer, seller);
    await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    await request(app)
      .post(`/listings/${listingId}/sale/confirm`)
      .set(auth(buyer));
  }

  it("makes a confirmed sale final", async () => {
    await chat(listingId, buyer, seller);
    await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    await request(app)
      .post(`/listings/${listingId}/sale/confirm`)
      .set(auth(buyer));

    const reopen = await request(app)
      .patch(`/listings/${listingId}/status`)
      .set(auth(seller))
      .send({ status: "active" });
    expect(reopen.status).toBe(409);
    expect(await listingStatus(listingId)).toBe("sold");
  });

  it("lets the seller delete a sold listing right away and keeps the sale", async () => {
    await confirmSale();

    const del = await request(app)
      .delete(`/listings/${listingId}`)
      .set(auth(seller));
    expect(del.status).toBe(204);

    const sale = await pool.query(
      "SELECT listing_id, listing_title, status FROM listing_sales",
    );
    expect(sale.rows).toEqual([
      { listing_id: null, listing_title: "Road bike", status: "confirmed" },
    ]);
  });

  it("deletes a sold listing automatically 7 days after the sale", async () => {
    await confirmSale();

    await runSoldListingCleanup();
    expect(await listingStatus(listingId)).toBe("sold");

    await pool.query(
      "UPDATE listing_sales SET responded_at = now() - interval '7 days 1 minute'",
    );
    await runSoldListingCleanup();

    const gone = await request(app).get(`/listings/${listingId}`);
    expect(gone.status).toBe(404);
    const sale = await pool.query("SELECT status FROM listing_sales");
    expect(sale.rows[0].status).toBe("confirmed");
  });

  it("does not auto-delete listings sold outside the app", async () => {
    await request(app)
      .patch(`/listings/${listingId}/status`)
      .set(auth(seller))
      .send({ status: "sold" });
    await pool.query(
      "UPDATE listings SET created_at = now() - interval '30 days' WHERE id = $1",
      [listingId],
    );
    await runSoldListingCleanup();
    expect(await listingStatus(listingId)).toBe("sold");
  });

  it("returns the listing to active on decline and allows one request per buyer", async () => {
    const other = await registerTestUser();
    await chat(listingId, buyer, seller);
    await chat(listingId, other, seller);

    await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    const declined = await request(app)
      .post(`/listings/${listingId}/sale/decline`)
      .set(auth(buyer));
    expect(declined.status).toBe(200);
    expect(declined.body.sale.status).toBe("declined");
    expect(await listingStatus(listingId)).toBe("active");

    const again = await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });
    expect(again.status).toBe(409);

    const candidates = await request(app)
      .get(`/listings/${listingId}/buyer-candidates`)
      .set(auth(seller));
    const declinedBuyer = candidates.body.candidates.find(
      (c: { id: string }) => c.id === buyer.id,
    );
    expect(declinedBuyer.previousStatus).toBe("declined");

    const toOther = await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: other.id });
    expect(toOther.status).toBe(201);
  });

  it("expires a pending sale after 72 hours and reopens the listing", async () => {
    await chat(listingId, buyer, seller);
    await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });

    await pool.query(
      "UPDATE listing_sales SET expires_at = now() - interval '1 minute' WHERE listing_id = $1",
      [listingId],
    );

    const late = await request(app)
      .post(`/listings/${listingId}/sale/confirm`)
      .set(auth(buyer));
    expect(late.status).toBe(404);
    expect(await listingStatus(listingId)).toBe("active");

    const sellerView = await request(app)
      .get(`/listings/${listingId}/sale`)
      .set(auth(seller));
    expect(sellerView.body.sale.status).toBe("expired");
  });

  it("lets the seller withdraw a pending request but not mark it sold elsewhere", async () => {
    await chat(listingId, buyer, seller);
    await request(app)
      .post(`/listings/${listingId}/sale`)
      .set(auth(seller))
      .send({ buyerId: buyer.id });

    const soldElsewhere = await request(app)
      .patch(`/listings/${listingId}/status`)
      .set(auth(seller))
      .send({ status: "sold" });
    expect(soldElsewhere.status).toBe(409);

    const withdraw = await request(app)
      .patch(`/listings/${listingId}/status`)
      .set(auth(seller))
      .send({ status: "active" });
    expect(withdraw.status).toBe(204);
    expect(await listingStatus(listingId)).toBe("active");

    const buyerView = await request(app)
      .get(`/listings/${listingId}/sale`)
      .set(auth(buyer));
    expect(buyerView.body.sale.status).toBe("cancelled");
  });

  it("marks a listing sold outside the app without a sale record", async () => {
    const res = await request(app)
      .patch(`/listings/${listingId}/status`)
      .set(auth(seller))
      .send({ status: "sold" });
    expect(res.status).toBe(204);
    expect(await listingStatus(listingId)).toBe("sold");

    const sale = await request(app)
      .get(`/listings/${listingId}/sale`)
      .set(auth(seller));
    expect(sale.body.sale).toBeNull();

    const del = await request(app)
      .delete(`/listings/${listingId}`)
      .set(auth(seller));
    expect(del.status).toBe(204);
  });

  it("no longer lets the edit endpoint change the status", async () => {
    await request(app).put(`/listings/${listingId}`).set(auth(seller)).send({
      title: "Road bike",
      description: "Good condition",
      price: 250,
      city: "Sofia",
      categoryId,
      status: "sold",
    });
    expect(await listingStatus(listingId)).toBe("active");
  });
});
