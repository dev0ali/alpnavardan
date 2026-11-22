import test from "node:test";
import assert from "node:assert/strict";
import {
  BOOKING_STATUS_CANCELLED,
  BOOKING_STATUS_CONFIRMED,
  BOOKING_STATUS_PENDING,
  capacityStats,
  computeBookingStats,
  filterBookings,
  orderProgramCategories,
  todayJalaliLabel,
} from "../src/lib/admin-ui-helpers";
import { cardThumbSrc, previewSrc, thumbSrc } from "../src/lib/media-preview";
import { cleanUploadRel, relFromUploadUrl } from "../src/lib/media-thumbs";

test("computeBookingStats counts statuses, active guests, and vehicles accurately", () => {
  const sample = [
    { status: BOOKING_STATUS_PENDING, guests: 2, hasVehicle: true },
    { status: BOOKING_STATUS_CONFIRMED, guests: 3, hasVehicle: false },
    { status: BOOKING_STATUS_CANCELLED, guests: 4, hasVehicle: true },
    { status: BOOKING_STATUS_PENDING, guests: 1, hasVehicle: true },
  ];
  const stats = computeBookingStats(sample);
  assert.deepEqual(stats, {
    total: 4,
    pending: 2,
    confirmed: 1,
    cancelled: 1,
    activeGuests: 6,
    totalGuests: 10,
    withVehicle: 2,
  });
});

test("filterBookings filters by status and Persian/English digits in query", () => {
  const rows = [
    {
      status: BOOKING_STATUS_PENDING,
      guests: 2,
      hasVehicle: true,
      fullName: "الهام الیاسی",
      programTitle: "صعود قله آزادکوه",
      programSlug: "azadkuh-kalar",
      trackingCode: "ALP-58412",
      phone: "09124829104",
    },
    {
      status: BOOKING_STATUS_CONFIRMED,
      guests: 1,
      hasVehicle: false,
      fullName: "دانا فرجی",
      programTitle: "کارگاه کلک‌چال",
      programSlug: "kolakchal-winter",
      trackingCode: "ALP-58398",
      phone: "09137996285",
    },
    {
      status: BOOKING_STATUS_CANCELLED,
      guests: 1,
      hasVehicle: false,
      fullName: "یاسمن هدایتی",
      programTitle: "توچال شبانه",
      programSlug: "tochal-night",
      trackingCode: "ALP-58352",
      phone: "09128834019",
    },
  ];

  assert.equal(filterBookings(rows, "all", "").length, 3);
  assert.equal(filterBookings(rows, BOOKING_STATUS_CONFIRMED, "").length, 1);
  assert.equal(filterBookings(rows, "all", "۵۸۴۱۲").length, 1);
  assert.equal(filterBookings(rows, "all", "آزادکوه")[0]?.fullName, "الهام الیاسی");
  assert.equal(filterBookings(rows, BOOKING_STATUS_PENDING, "دانا").length, 0);
});

test("capacityStats handles zero capacity, normal, warning, and full thresholds", () => {
  assert.deepEqual(capacityStats(0, 0), { booked: 0, capacity: 0, pct: 0, tone: "ok" });
  assert.deepEqual(capacityStats(4, 16), { booked: 4, capacity: 16, pct: 25, tone: "ok" });
  assert.deepEqual(capacityStats(12, 16), { booked: 12, capacity: 16, pct: 75, tone: "warn" });
  assert.deepEqual(capacityStats(20, 18), { booked: 20, capacity: 18, pct: 100, tone: "full" });
});

test("todayJalaliLabel returns a non-empty date string", () => {
  const out = todayJalaliLabel(new Date("2026-11-20T12:00:00Z"));
  assert.ok(out.length > 4);
});

test("previewSrc, thumbSrc and cardThumbSrc build distinct full vs cached thumbnail URLs", () => {
  assert.equal(previewSrc("/uploads/media/2026-11/damavand.jpg"), "/api/media/file?p=media%2F2026-11%2Fdamavand.jpg");
  assert.equal(thumbSrc("/uploads/media/2026-11/damavand.jpg"), "/api/media/file?p=media%2F2026-11%2Fdamavand.jpg&thumb=1");
  assert.equal(cardThumbSrc("/uploads/media/2026-11/damavand.jpg"), "/api/media/file?p=media%2F2026-11%2Fdamavand.jpg&thumb=2");
  assert.equal(cardThumbSrc("https://example.com/a.jpg"), "https://example.com/a.jpg");
  assert.equal(cardThumbSrc(""), "");
});

test("cleanUploadRel blocks path traversal and direct .thumbs/.thumbs-cards access", () => {
  assert.equal(cleanUploadRel("media/2026-11/a.jpg"), "media/2026-11/a.jpg");
  assert.equal(cleanUploadRel("../secret.txt"), "secret.txt");
  assert.equal(cleanUploadRel(".thumbs/media/2026-11/a.jpg"), "");
  assert.equal(cleanUploadRel(".thumbs-cards/media/2026-11/a.jpg"), "");
  assert.equal(relFromUploadUrl("/uploads/media/2026-11/a.jpg"), "media/2026-11/a.jpg");
  assert.equal(relFromUploadUrl("/uploads/.thumbs/a.jpg"), "");
  assert.equal(relFromUploadUrl("/uploads/.thumbs-cards/a.jpg"), "");
});

test("orderProgramCategories places educational categories at the end with icon fallback", () => {
  const ordered = orderProgramCategories([
    { name: "کوهنوردی", icon: "Mountain" },
    { name: "آموزشی", icon: "" },
    { name: "طبیعت‌گردی", icon: "Leaf" },
  ]);
  assert.deepEqual(ordered, [
    { name: "کوهنوردی", icon: "Mountain" },
    { name: "طبیعت‌گردی", icon: "Leaf" },
    { name: "آموزشی", icon: "GraduationCap" },
  ]);
});

