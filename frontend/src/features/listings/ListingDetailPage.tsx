import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  fetchListing,
  deleteListingRequest,
  reportListingRequest,
  setListingStatusRequest,
  type ListingDetail,
} from "../../lib/listings/listingsApi";
import { deleteImages } from "../../lib/uploads/uploadsApi";
import { useCurrentUser } from "../../lib/useCurrentUser";
import { formatPrice, formatDate } from "../../lib/format";
import { clearListingsCache } from "./useListings";
import { useToast } from "../../components/Toast/useToast";
import EditListingModal from "./EditListingModal";
import ConfirmModal from "./ConfirmModal";
import ReportListingModal from "./ReportListingModal";
import FavoriteButton from "../../components/Favorites/FavoriteButton";
import Spinner from "../../components/Spinner/Spinner";
import RatingSummary from "../../components/Reviews/RatingSummary";

import styles from "./ListingDetailPage.module.css";

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const goBack = () => {
    if (location.key !== "default") navigate(-1);
    else navigate("/listings");
  };

  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const { userId: currentUserId, isAdmin } = useCurrentUser();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);

  const reqIdRef = useRef(0);

  const load = useCallback(async () => {
    if (!id) return;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setNotFound(false);
    setActiveImage(0);

    try {
      const data = await fetchListing(id);
      if (reqId !== reqIdRef.current) return;
      setListing(data);
    } catch {
      if (reqId !== reqIdRef.current) return;
      setNotFound(true);
      setListing(null);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleSold = async () => {
    if (!listing) return;
    const next = listing.status === "sold" ? "active" : "sold";
    setStatusSaving(true);
    try {
      await setListingStatusRequest(listing.id, next);
      setListing((prev) => (prev ? { ...prev, status: next } : prev));
      clearListingsCache();
      toast.success(
        next === "sold" ? "Marked as sold." : "Listing is available again.",
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update listing.",
      );
    } finally {
      setStatusSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!listing) return;

    setDeleting(true);

    const urls = (listing.listing_images ?? []).map((img) => img.url);

    try {
      await deleteListingRequest(listing.id);
    } catch (err) {
      setDeleting(false);
      setConfirmOpen(false);
      toast.error(err instanceof Error ? err.message : "Could not delete listing.");
      return;
    }

    if (urls.length > 0) {
      await deleteImages(urls).catch(() => {});
    }

    setDeleting(false);
    clearListingsCache();
    toast.success("Listing deleted.");
    navigate("/listings");
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.state}>
          <Spinner size="lg" />
          <span>Loading…</span>
        </div>
      </div>
    );
  }

  if (notFound || !listing) {
    return (
      <div className={styles.page}>
        <div className={styles.state}>
          <h2>Listing not found</h2>
          <p>This listing doesn’t exist or has been removed.</p>
          <button type="button" onClick={goBack} className={styles.back}>
            ← Back
          </button>
        </div>
      </div>
    );
  }

  const images = listing.listing_images ?? [];
  const hasImages = images.length > 0;
  const seller = listing.profiles;
  const isOwner = !!currentUserId && seller?.id === currentUserId;
  const canDelete = isOwner || isAdmin;

  const handleReport = async (reason: string) => {
    if (!listing || !currentUserId) return;
    setReporting(true);

    try {
      await reportListingRequest(listing.id, reason);
      toast.success("Thanks - we’ll review this listing.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not report this listing.";
      if (message.includes("already reported")) {
        toast.info(message);
      } else {
        toast.error(message);
      }
    } finally {
      setReporting(false);
      setReportOpen(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <button type="button" onClick={goBack} className={styles.back}>
          ← Back
        </button>

        <div className={styles.layout}>
          <div className={styles.gallery}>
            <div className={styles.mainImage}>
              {hasImages ? (
                <img src={images[activeImage]?.url} alt={listing.title} />
              ) : (
                <div className={styles.placeholder}>No image</div>
              )}

              {listing.status === "sold" && (
                <span className={styles.soldBanner}>Sold</span>
              )}

              <FavoriteButton listingId={listing.id} variant="detail" />

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    className={`${styles.navArrow} ${styles.navPrev}`}
                    onClick={() =>
                      setActiveImage(
                        (i) => (i - 1 + images.length) % images.length,
                      )
                    }
                    aria-label="Previous image"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className={`${styles.navArrow} ${styles.navNext}`}
                    onClick={() =>
                      setActiveImage((i) => (i + 1) % images.length)
                    }
                    aria-label="Next image"
                  >
                    ›
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className={styles.thumbs}>
                {images.map((img, i) => (
                  <button
                    key={`${img.url}-${i}`}
                    type="button"
                    className={`${styles.thumb} ${i === activeImage ? styles.thumbActive : ""}`}
                    onClick={() => setActiveImage(i)}
                    aria-label={`Image ${i + 1}`}
                  >
                    <img src={img.url} alt={`${listing.title} ${i + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={styles.info}>
            {listing.categories?.name && (
              <span className={styles.badge}>{listing.categories.name}</span>
            )}

            <h1 className={styles.title}>{listing.title}</h1>
            <p className={styles.price}>{formatPrice(listing.price)}</p>
            <p className={styles.meta}>
              📍 {listing.city || "Location not specified"}
              {listing.created_at && ` · ${formatDate(listing.created_at)}`}
            </p>

            {canDelete && (
              <div className={styles.ownerActions}>
                {isOwner && (
                  <>
                    <button
                      type="button"
                      className={styles.editBtn}
                      onClick={() => setEditOpen(true)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={styles.statusBtn}
                      onClick={toggleSold}
                      disabled={statusSaving}
                    >
                      {statusSaving
                        ? "Saving…"
                        : listing.status === "sold"
                          ? "Mark as available"
                          : "Mark as sold"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className={styles.deleteBtn}
                  onClick={() => setConfirmOpen(true)}
                  disabled={deleting}
                >
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              </div>
            )}

            {listing.description && (
              <>
                <div className={styles.divider} />
                <h2 className={styles.sectionTitle}>Description</h2>
                <p className={styles.description}>{listing.description}</p>
              </>
            )}

            <div className={styles.divider} />
            <h2 className={styles.sectionTitle}>Seller</h2>
            {seller ? (
              <Link to={`/profile/${seller.id}`} className={styles.seller}>
                <div className={styles.sellerAvatar}>
                  {seller.avatar_url ? (
                    <img
                      src={seller.avatar_url}
                      alt={seller.name ?? "Seller"}
                    />
                  ) : (
                    <span>
                      {(seller.name ?? "?").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className={styles.sellerInfo}>
                  <span className={styles.sellerName}>
                    {seller.name || "Unnamed user"}
                  </span>
                  {listing.sellerStats && (
                    <span className={styles.sellerRating}>
                      <RatingSummary summary={listing.sellerStats.asSeller} />
                      {listing.sellerStats.soldCount > 0 && (
                        <span className={styles.sellerSold}>
                          · {listing.sellerStats.soldCount} sold
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </Link>
            ) : (
              <p className={styles.meta}>Unknown seller</p>
            )}

            {seller && !isOwner && listing.status !== "sold" && (
              <button
                type="button"
                className={styles.messageBtn}
                onClick={() => {
                  if (currentUserId) {
                    navigate(`/messages/${listing.id}/${seller.id}`);
                  } else {
                    navigate("/login");
                  }
                }}
              >
                💬 Message seller
              </button>
            )}

            {!isOwner && (
              <button
                type="button"
                className={styles.reportBtn}
                onClick={() => {
                  if (currentUserId) {
                    setReportOpen(true);
                  } else {
                    navigate("/login");
                  }
                }}
              >
                🚩 Report listing
              </button>
            )}
          </div>
        </div>
      </div>

      {isOwner && (
        <EditListingModal
          listingId={listing.id}
          open={editOpen}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            load();
          }}
        />
      )}

      {canDelete && (
        <ConfirmModal
          open={confirmOpen}
          title="Delete listing"
          message="Delete this listing? This cannot be undone."
          confirmLabel="Delete"
          loadingLabel="Deleting…"
          loading={deleting}
          onConfirm={confirmDelete}
          onClose={() => setConfirmOpen(false)}
        />
      )}

      {!isOwner && (
        <ReportListingModal
          open={reportOpen}
          loading={reporting}
          onSubmit={handleReport}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
