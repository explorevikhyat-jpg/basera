// Fictional, clearly labelled sample records for previews and local demos.
// These locations and availability details are not real property claims.
const BENGALURU_AREAS = [
  { name: "Koramangala", lat: 12.9352, lng: 77.6245, rent: 14500 },
  { name: "HSR Layout", lat: 12.9116, lng: 77.6389, rent: 15500 },
  { name: "Whitefield", lat: 12.9698, lng: 77.75, rent: 17500 },
  { name: "Indiranagar", lat: 12.9784, lng: 77.6408, rent: 19000 },
  { name: "BTM Layout", lat: 12.9166, lng: 77.6101, rent: 12000 },
  { name: "Marathahalli", lat: 12.9591, lng: 77.6974, rent: 14500 },
  { name: "Bellandur", lat: 12.925, lng: 77.676, rent: 16500 },
  { name: "Electronic City", lat: 12.8452, lng: 77.6602, rent: 10500 },
  { name: "JP Nagar", lat: 12.9063, lng: 77.5857, rent: 13500 },
  { name: "Jayanagar", lat: 12.925, lng: 77.5838, rent: 15500 },
  { name: "Hebbal", lat: 13.0358, lng: 77.597, rent: 15000 },
  { name: "Yelahanka", lat: 13.1007, lng: 77.5963, rent: 10500 },
  { name: "Brookefield", lat: 12.966, lng: 77.717, rent: 16000 },
  { name: "Sarjapur Road", lat: 12.9102, lng: 77.687, rent: 15000 },
  { name: "Mahadevapura", lat: 12.9914, lng: 77.687, rent: 15500 },
  { name: "CV Raman Nagar", lat: 12.985, lng: 77.663, rent: 14500 },
  { name: "Bannerghatta Road", lat: 12.895, lng: 77.601, rent: 13000 },
  { name: "Rajajinagar", lat: 12.991, lng: 77.556, rent: 14000 },
];

const DELHI_AREAS = [
  { name: "Kamla Nagar", rent: 9500 }, { name: "Hudson Lane", rent: 13500 },
  { name: "GTB Nagar", rent: 8500 }, { name: "Vijay Nagar", rent: 10500 },
  { name: "Mukherjee Nagar", rent: 9000 },
];
const PUNE_AREAS = [
  { name: "Kothrud", rent: 10500 }, { name: "Viman Nagar", rent: 14500 },
  { name: "Hinjewadi", rent: 12500 },
];

const ROOM_TYPES = ["2-sharing", "3-sharing", "Single", "Single (co-living)", "1 BHK", "2BHK flat"];
const GENDERS = ["Any", "Female", "Male"];
const AUDIENCES = ["students", "professionals", ["students", "professionals"]];
const AMENITIES = [
  "Shared kitchen and study corner.",
  "Common lounge with weekly housekeeping.",
  "Furnished room with desk and wardrobe.",
  "Quiet residential lane with nearby groceries.",
  "Laundry access and a shared dining area.",
  "Co-living layout with a small work-from-home area.",
  "Simple room setup near local bus connections.",
  "Bright common areas and a shared balcony.",
];

function demoUuid(sequence) {
  return `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

function buildListings({ city, areas, count, idStart, cityCode }) {
  return Array.from({ length: count }, (_, offset) => {
    const sequence = offset + 1;
    const area = areas[(offset * 7 + Math.floor(offset / areas.length)) % areas.length];
    const type = ROOM_TYPES[(offset * 5 + Math.floor(offset / 4)) % ROOM_TYPES.length];
    const ac = offset % 3 === 0 ? "AC" : offset % 3 === 1 ? "Non-AC" : "";
    const rent = Math.max(6500, area.rent + ((offset * 1700) % 10000) - 3500);
    return {
      id: demoUuid(idStart + offset),
      city,
      title: `${area.name} ${type} · Demo ${String(sequence).padStart(2, "0")}`,
      area: area.name,
      rent,
      type,
      gender: GENDERS[(offset * 2 + 1) % GENDERS.length],
      tenantFor: AUDIENCES[(offset * 2) % AUDIENCES.length],
      ac,
      food: offset % 2 === 0,
      wifi: offset % 5 !== 1,
      dist: Number((0.3 + ((offset * 13) % 27) / 10).toFixed(1)),
      lat: null,
      lng: null,
      notes: `DEMO DATA — fictional ${cityCode} sample. Not verified, available, or bookable. ${AMENITIES[(offset * 3) % AMENITIES.length]}`,
      status: "unverified",
      premium: false,
      reviews: [],
      demoData: true,
    };
  });
}

// 60 Bengaluru + 25 Delhi NCR + 15 Pune = 100 generated listings.
export const DEMO_PROPERTIES = [
  ...buildListings({ city: "Bengaluru", areas: BENGALURU_AREAS, count: 60, idStart: 1001, cityCode: "Bengaluru" }),
  ...buildListings({ city: "Delhi NCR", areas: DELHI_AREAS, count: 25, idStart: 2001, cityCode: "Delhi NCR" }),
  ...buildListings({ city: "Pune", areas: PUNE_AREAS, count: 15, idStart: 3001, cityCode: "Pune" }),
];

const POST_TOPICS = [
  ["Marketplace", "A sample desk and chair bundle is listed for a mock move-out near Koramangala."],
  ["Event", "A sample Saturday study circle is planned for residents around HSR Layout."],
  ["Help", "Sample question: which nearby laundry service should a new resident compare first?"],
  ["General", "A sample welcome note for students and professionals who have just moved to Bengaluru."],
  ["Marketplace", "Sample moving boxes are available for exchange after a fictional move near Whitefield."],
  ["Event", "A sample community breakfast is being planned for residents near Indiranagar."],
  ["Help", "Sample question: what should someone check before choosing a shared internet plan?"],
  ["Marketplace", "A sample study lamp and bookshelf are listed together for a fictional room change."],
  ["General", "Sample reminder: agree on quiet hours before sharing a flat with new roommates."],
  ["Event", "A sample board-game evening is planned for a co-living lounge in BTM Layout."],
  ["Help", "Sample question: which details are useful to compare on a room inspection checklist?"],
  ["Marketplace", "A sample kitchen starter set is listed for exchange by a fictional resident."],
  ["Event", "A sample weekend walk is planned for residents around JP Nagar."],
  ["General", "Sample tip: keep a shared list of household supplies and rotate restocking."],
  ["Help", "Sample question: what documents should a tenant review before signing a real rental agreement?"],
  ["Marketplace", "A sample office chair is listed for a mock move-out near Marathahalli."],
  ["Event", "A sample job-search peer session is planned for professionals near Bellandur."],
  ["General", "Sample reminder: confirm visitor and guest policies with housemates early."],
  ["Help", "Sample question: how do housemates usually split recurring utility bills fairly?"],
  ["Marketplace", "A sample set of storage shelves is listed for exchange after a fictional move."],
  ["Event", "A sample Sunday meal-prep meetup is planned for students near Electronic City."],
  ["General", "Sample tip: label shared food and agree on refrigerator space before move-in."],
  ["Help", "Sample question: what should a renter ask about water supply and maintenance response times?"],
  ["Event", "A sample orientation meetup is planned for newcomers around Yelahanka."],
];

export const DEMO_POSTS = Array.from({ length: 24 }, (_, offset) => {
  const [tag, text] = POST_TOPICS[offset];
  return {
    id: demoUuid(4001 + offset),
    author: `Demo Member ${String(offset + 1).padStart(2, "0")}`,
    tag,
    text: `DEMO COMMUNITY POST — ${text}`,
    date: `${offset + 1}d ago`,
    likes: (offset * 7) % 19,
    demoData: true,
  };
});

export const DEMO_DATA_COUNTS = {
  bengaluruListings: 60,
  delhiListings: 25,
  puneListings: 15,
  communityPosts: DEMO_POSTS.length,
};
