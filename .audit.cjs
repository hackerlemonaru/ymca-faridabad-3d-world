// src/config/campus2026.ts
/**
* Re-scanned & Photo-Vetted 2026 Campus Layout (Zoom-19 Satellite + Official Map Board + syefDq8-mqE Walkthrough)
* Every perimeter & internal road has clear right-of-way:
*  - Main Avenue: Z = -24 (X = -175 -> +164)
*  - Right-Side West Exit Road: X = -161 (Z = -24 -> +104), directly linking Gate 1 -> Gate 2 Exit!
*  - Gate 2 Bank/Exit Spur: Z = +90 (X = -172 -> -15)
*  - South Perimeter Exit Road: Z = +104 (X = -161 -> +164), linking SE -> C.V. Raman -> Mech -> CCSD -> T&P -> Gate 2!
*  - East Perimeter Road: X = +164 (Z = -124 -> +104), linking South Road -> Girls Hostels -> NE Exit Gate G3!
*/
const VERIFIED_BUILDINGS_2026 = [
	{
		id: "B01",
		shortLabel: "University Sports Ground",
		name: "University Sports Ground (Football & Cricket Field)",
		rect: [
			-156,
			-110,
			-10,
			-38
		],
		floors: 0,
		heightM: .1,
		style: "open_ground"
	},
	{
		id: "B02",
		shortLabel: "Basketball Court",
		name: "Outdoor Basketball Court",
		rect: [
			-22,
			-70,
			-3,
			-40
		],
		floors: 0,
		heightM: .1,
		style: "open_ground"
	},
	{
		id: "B03",
		shortLabel: "Sports Amphitheatre & Room",
		name: "Red-Brick Tiered Sports Stand & Sports Room",
		rect: [
			2,
			-68,
			15,
			-48
		],
		floors: 2,
		heightM: 6.5,
		style: "ymca_1969_brick"
	},
	{
		id: "B04",
		shortLabel: "Lal Chowk Courtyard",
		name: "Lal Chowk Concrete-Grid Student Courtyard",
		rect: [
			2,
			-48,
			21,
			-30
		],
		floors: 0,
		heightM: .12,
		style: "open_ground"
	},
	{
		id: "B05",
		shortLabel: "Dispensary & VC Residence",
		name: "University Health Centre (Dispensary) & VC Lodge",
		rect: [
			21,
			-102,
			42,
			-78
		],
		floors: 2,
		heightM: 7.8,
		style: "ymca_1969_brick"
	},
	{
		id: "B06",
		shortLabel: "North IT & MCA Block",
		name: "North 1969 Red-Brick Science & MCA Wing",
		rect: [
			21,
			-66,
			56,
			-34
		],
		floors: 3,
		heightM: 11.8,
		style: "ymca_1969_brick"
	},
	{
		id: "B07",
		shortLabel: "Staff Quarters H-Block A",
		name: "Faculty & Staff Residential Quarters (Block A)",
		rect: [
			66,
			-114,
			108,
			-86
		],
		floors: 5,
		heightM: 17.2,
		style: "lalitha_hostel"
	},
	{
		id: "B08",
		shortLabel: "Staff Quarters H-Block B",
		name: "Faculty & Staff Residential Quarters (Block B)",
		rect: [
			116,
			-114,
			154,
			-86
		],
		floors: 5,
		heightM: 17.2,
		style: "lalitha_hostel"
	},
	{
		id: "B09",
		shortLabel: "Central Library & CSE Dept",
		name: "Pt. Deen Dayal Upadhyay Central Library & Dept. of Computer Engg.",
		rect: [
			-84,
			-12,
			-24,
			14
		],
		floors: 3,
		heightM: 12.2,
		style: "ymca_1969_brick"
	},
	{
		id: "B10",
		shortLabel: "Electrical & Electronics Block",
		name: "Dept. of Electrical Engg. & Dept. of Electronics Engg.",
		rect: [
			-24,
			-14,
			21,
			8
		],
		floors: 3,
		heightM: 12.2,
		style: "ymca_1969_brick"
	},
	{
		id: "B11",
		shortLabel: "LBS Admin & Vivekanand Aud.",
		name: "Lal Bahadur Shastri Admin Block, Overpass Bridge & Vivekanand Auditorium",
		rect: [
			21,
			-12,
			66,
			14
		],
		floors: 3,
		heightM: 12.4,
		style: "ymca_1969_brick"
	},
	{
		id: "B12",
		shortLabel: "Shri Krishna Cafeteria",
		name: "Shri Krishna Bhawan — New AC Cafeteria & Hostel Wing",
		rect: [
			-150,
			-10,
			-130,
			24
		],
		floors: 5,
		heightM: 18.8,
		style: "cafeteria_modern"
	},
	{
		id: "B13",
		shortLabel: "IOB Bank, ATM & Academic Branch",
		name: "Indian Overseas Bank + 24x7 ATM & Academic / Admission Branch",
		rect: [
			-150,
			66,
			-118,
			81
		],
		floors: 4,
		heightM: 14.8,
		style: "cream_chajja_academic"
	},
	{
		id: "B14",
		shortLabel: "Training & Placement Cell",
		name: "Employment, Training & Placement Cell (T&P)",
		rect: [
			-150,
			91,
			-131,
			102
		],
		floors: 4,
		heightM: 14.5,
		style: "cream_chajja_academic"
	},
	{
		id: "B15",
		shortLabel: "Vishwakarma CCSD (B.Voc)",
		name: "Vishwakarma Bhawan — Community College of Skill Development (CCSD)",
		rect: [
			-122,
			88,
			-88,
			101
		],
		floors: 3,
		heightM: 11.6,
		style: "cream_chajja_academic"
	},
	{
		id: "B16",
		shortLabel: "Shakuntalam Multipurpose Hall",
		name: "Shakuntalam Auditorium & Indoor Badminton Courts",
		rect: [
			-50,
			22,
			-18,
			64
		],
		floors: 2,
		heightM: 12.5,
		style: "shakuntalam_hall"
	},
	{
		id: "B17",
		shortLabel: "Management Studies & RE CoE",
		name: "Dept. of Management Studies (MBA) & Royal Enfield Training Centre",
		rect: [
			-84,
			58,
			-58,
			73
		],
		floors: 2,
		heightM: 8.4,
		style: "ymca_1969_brick"
	},
	{
		id: "B18",
		shortLabel: "Central Workshop (Indo-German)",
		name: "Indo-German Central Machine, Fitting & Welding Workshops",
		rect: [
			-15,
			22,
			30,
			64
		],
		floors: 1,
		heightM: 7.8,
		style: "sawtooth_workshop"
	},
	{
		id: "B19",
		shortLabel: "Dept. of Mechanical Engg.",
		name: "Department of Mechanical Engineering",
		rect: [
			-68,
			79,
			-20,
			97
		],
		floors: 3,
		heightM: 12,
		style: "white_frame_red_brick"
	},
	{
		id: "B20",
		shortLabel: "C. V. Raman Science Block (8F)",
		name: "C. V. Raman Block (Sciences, Elevators & Maharishi Narad Media Studio)",
		rect: [
			-14,
			75,
			30,
			97
		],
		floors: 8,
		heightM: 28.8,
		style: "cv_raman_modern"
	},
	{
		id: "B21",
		shortLabel: "Civil & Environmental Labs",
		name: "Civil Engineering, Stores & Multimedia Labs Courtyard",
		rect: [
			44,
			24,
			84,
			88
		],
		floors: 3,
		heightM: 11.4,
		style: "ymca_1969_brick"
	},
	{
		id: "B22",
		shortLabel: "A. Lalitha Girls Hostel (6F)",
		name: "A. Lalitha Bhawan — 6-Story Girls Hostel Courtyard Block",
		rect: [
			96,
			-14,
			150,
			22
		],
		floors: 6,
		heightM: 21.6,
		style: "lalitha_hostel"
	},
	{
		id: "B23",
		shortLabel: "Girls Hostel (Kasturba/Sarojini)",
		name: "Girls Hostel Complex (Kasturba, Sarojini & Mother Teresa Halls)",
		rect: [
			96,
			62,
			152,
			97
		],
		floors: 4,
		heightM: 14.6,
		style: "lalitha_hostel"
	}
];
// src/world/campusPlanting.ts
/** [minX, minZ, maxX, maxZ] corridors a tree must never stand in. */
const ROAD_CORRIDORS = [
	[
		-182,
		-28.1,
		166,
		-19.9,
		"Main Avenue"
	],
	[
		-165.5,
		-20,
		-158,
		110.5,
		"West Exit Road"
	],
	[
		-176,
		81.6,
		-84,
		87.4,
		"Gate 2 Driveway"
	],
	[
		-165.5,
		103,
		167.5,
		110.5,
		"South Perimeter Road"
	],
	[
		160,
		-120,
		167.5,
		110.5,
		"East Perimeter Road"
	],
	[
		86,
		-20,
		92.5,
		110.5,
		"Hostel East Connector"
	],
	[
		86,
		52.2,
		160,
		58.8,
		"Girls Hostel Court"
	],
	[
		60.5,
		-83,
		66.5,
		-24,
		"North Service Lane"
	],
	[
		60.5,
		-86,
		160,
		-80,
		"Quarters Service Road"
	],
	[
		-58,
		16,
		-51,
		78,
		"Shakuntalam Road"
	],
	[
		33,
		18,
		39.5,
		103,
		"Central Spine"
	]
];
/** Footprints of the two paving aprons built with the library and canteen. */
const APRON_CORRIDORS = [
	[
		-74.5,
		-19.6,
		-63.5,
		-11,
		"Library walking way"
	],
	[
		-130.2,
		-5.5,
		-120.3,
		19.5,
		"Canteen terrace"
	],
	[
		-129.5,
		19.6,
		-123.5,
		24.8,
		"Canteen shop"
	]
];
function buildCampusPlanting() {
	const placements = [];
	const rnd = (i) => {
		const v = Math.sin(i * 91.73 + 4.19) * 21841.13;
		return v - Math.floor(v);
	};
	const rotate = (i, pool) => pool[i % pool.length];
	const avenue = (x0, x1, z, step, pool, seedBase, jitter = 1.3) => {
		let i = 0;
		for (let x = x0; x <= x1; x += step, i++) {
			const jx = (rnd(seedBase + i * 3.1) - .5) * jitter * 2;
			const jz = (rnd(seedBase + i * 5.7) - .5) * jitter * 2;
			placements.push({
				x: x + jx,
				z: z + jz,
				species: rotate(i, pool),
				scale: .82 + rnd(seedBase + i * 7.9) * .55,
				rotation: rnd(seedBase + i * 11.3) * Math.PI * 2
			});
		}
	};
	const avenueZ = (z0, z1, x, step, pool, seedBase, jitter = 1.3) => {
		let i = 0;
		for (let z = z0; z <= z1; z += step, i++) {
			const jx = (rnd(seedBase + i * 3.7) - .5) * jitter * 2;
			const jz = (rnd(seedBase + i * 6.1) - .5) * jitter * 2;
			placements.push({
				x: x + jx,
				z: z + jz,
				species: rotate(i, pool),
				scale: .82 + rnd(seedBase + i * 8.3) * .55,
				rotation: rnd(seedBase + i * 12.7) * Math.PI * 2
			});
		}
	};
	const cluster = (spots, pool, seedBase) => {
		spots.forEach(([x, z], i) => {
			placements.push({
				x,
				z,
				species: rotate(i, pool),
				scale: .8 + rnd(seedBase + i * 4.4) * .6,
				rotation: rnd(seedBase + i * 9.1) * Math.PI * 2
			});
		});
	};
	avenue(-166, -14, -33.4, 11.5, [
		"neem",
		"peepal",
		"gulmohar",
		"neem"
	], 101);
	avenue(-84, -76, -15, 12.5, ["ficus_topiary", "neem"], 211, .7);
	avenue(-62, 18, -15, 12.5, [
		"ficus_topiary",
		"neem",
		"ficus_topiary",
		"gulmohar"
	], 218, .7);
	avenue(98, 148, -16.2, 13, [
		"ashoka",
		"neem",
		"gulmohar",
		"peepal"
	], 307, .6);
	avenueZ(-108, -42, -168.5, 12, [
		"peepal",
		"neem",
		"peepal"
	], 401);
	avenue(-156, -12, -114.4, 13, [
		"peepal",
		"neem",
		"gulmohar"
	], 503);
	cluster([
		[-118, 30],
		[-104, 26],
		[-90, 35],
		[-74, 28],
		[-112, 48],
		[-95, 52],
		[-100, 76],
		[-88, 76],
		[-60, 44],
		[-62, 28],
		[-62, 52]
	], [
		"gulmohar",
		"neem",
		"peepal",
		"palm"
	], 607);
	cluster([
		[-146, 27.5],
		[-134, 28.5],
		[-117.5, 12],
		[-117.5, -6],
		[-146, -12.5],
		[-118, 3]
	], [
		"palm",
		"neem",
		"palm",
		"gulmohar"
	], 709);
	cluster([
		[70, 34],
		[78, 46],
		[66, 60],
		[80, 30],
		[88, -52],
		[112, -56],
		[136, -48],
		[57.5, -74],
		[95, -74],
		[130, -74],
		[156, 40],
		[156, 80],
		[70, 96],
		[100, 100]
	], [
		"neem",
		"gulmohar",
		"peepal",
		"ashoka",
		"neem"
	], 811);
	avenueZ(-78, -30, 69.6, 10.5, [
		"ashoka",
		"ashoka",
		"neem"
	], 907);
	avenueZ(20, 100, 41.6, 11, [
		"ashoka",
		"neem",
		"ashoka"
	], 1009);
	avenue(98, 152, 60.6, 9.5, [
		"ficus_topiary",
		"neem",
		"ficus_topiary"
	], 1103, .5);
	avenue(-152, 142, 113.6, 24, [
		"peepal",
		"neem",
		"gulmohar",
		"peepal"
	], 1207, .9);
	cluster([
		[-80, -14.6],
		[-46, -14.6],
		[-38, -14.6],
		[-30, -14.6]
	], ["ficus_topiary"], 1301);
	cluster([
		[-82, -13.4],
		[-56, -13.4],
		[-49, -13.4],
		[-42, -13.4]
	], [
		"palm",
		"gulmohar",
		"palm",
		"neem"
	], 1409);
	return placements;
}
/** Reports every tree that stands inside a building, a carriageway or a paved apron. */
function auditPlanting(placements = buildCampusPlanting()) {
	const blockers = [];
	for (const p of placements) {
		for (const b of VERIFIED_BUILDINGS_2026) {
			if (b.floors <= 0 || b.style === "open_ground") continue;
			const [x0, z0, x1, z1] = b.rect;
			if (b.id === "B21" && p.x > 58.4 && p.x < 83.6 && p.z > 24.4 && p.z < 69.6) continue;
			if (p.x > x0 - .4 && p.x < x1 + .4 && p.z > z0 - .4 && p.z < z1 + .4) blockers.push(`${p.species} @ (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside ${b.id}`);
		}
		for (const [x0, z0, x1, z1, label] of [...ROAD_CORRIDORS, ...APRON_CORRIDORS]) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) blockers.push(`${p.species} @ (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) on ${label}`);
	}
	const species = Array.from(new Set(placements.map((p) => p.species)));
	return {
		total: placements.length,
		species,
		blockers
	};
}
// ../../../var/tmp/rntest/a.ts
const a = auditPlanting();
console.log("trees:", a.total, "| species:", a.species.join(", "));
console.log("blockers:", a.blockers.length);
a.blockers.forEach((b) => console.log("  -", b));
