// Trương Công Định hero block: every business name, sign style and venue placement in ONE table.
// NAMES: the user approved REAL names for the famous venues (2026-12-14, "Use real names"). Real names are used only
// where the research notes (references/21_truong_cong_dinh/NOTES.md §11) source them (OSM POI, sign seen in a walk
// video, articles); each entry says where. Where no name is sourced the sign stays generic ("café", the dish) — no
// invented names on famous venues. The background CATEGORIES names below remain FICTIONAL generic shops.
// The pre-approval fictional table is kept in data/backup/tcdData.fictional.js (see HANDOFF §10).
// Sign TEXT only: no logos, emblems or brand marks are reproduced; fonts, colours and layout are approximations.
// Positions are inferred (s + side, or OSM POI points) and are not exact reconstructions of the real shopfronts.
//
// Positions: s = metres along TCĐ from Khu Hòa Bình (0) to Phan Đình Phùng (319.6); side 'R'/'L' = right/left
// facing downhill (NOTES §11.0). House numbers are NOT used to choose sides (NOTES §1 correction).

// sign styles: lightbox = fascia lightbox band (night emissive ~0.8); neon = script tube logo on dark fascia (×4);
// gold = gold channel letters on black (×1.2); blade = vertical projecting lightbox; board = front-lit painted board
export const SIGN_STYLES = ['lightbox', 'neon', 'gold', 'blade', 'board'];

// category → share of hero frontage (NOTES §9 item 1) and fictional names [name, sub-line, bg, fg, style]
export const CATEGORIES = {
  cafe: { share: 0.22, names: [
    ['Sương Sớm Café', 'cà phê · bánh ngọt', '#2b3a2e', '#f3ead2', 'lightbox'],
    ['Gác Mây Coffee', 'coffee · tea · cacao', '#f4efe6', '#5a3a28', 'lightbox'],
    ['Tám Dốc Roastery', 'specialty coffee', '#121212', '#ffd27a', 'neon'],
    ['Café Lá Phong', 'cà phê muối · trà', '#7a4a22', '#fff2d6', 'board'],
    ['Thông Reo Café', 'acoustic tối thứ 7', '#1f3d36', '#c8f2e6', 'neon'],
    ['Ngõ Nhỏ Coffee', 'since 2019', '#efe3c8', '#2a2a2a', 'lightbox'],
  ] },
  restaurant: { share: 0.25, names: [
    ['Bếp Nhà Dốc', 'cơm nhà · lẩu gà lá é', '#7a1b10', '#ffe9a8', 'lightbox'],
    ['Pine Hill Kitchen', 'western · vietnamese', '#232a22', '#f0dca0', 'gold'],
    ['Quán Mây Ngàn', 'bánh căn · bánh xèo', '#f0c419', '#6a1a10', 'lightbox'],
    ['Lazy Fern Bistro', 'pasta · steak · wine', '#141414', '#e8c46a', 'gold'],
    ['Phở Đồi Thông', 'phở bò · phở gà', '#1d4f91', '#ffffff', 'lightbox'],
    ['Little Tavola', 'pizza · wood oven', '#2f5d3a', '#fff4dc', 'board'],
    ['Taco Sương Mù', 'mexican street food', '#c9442a', '#fff1c8', 'lightbox'],
  ] },
  bar: { share: 0.15, names: [
    ['Fogline Bar', 'cocktails · live music', '#0e0e10', '#7fd6ff', 'neon'],
    ['The Crooked Pine', 'craft beer · whisky', '#151515', '#ffb347', 'neon'],
    ['Lantern Moth', 'bar & lounge', '#1a1014', '#ff7ab8', 'neon'],
    ['Bar 8 Độ', 'chill · cocktails', '#111111', '#ffffff', 'neon'],
    ['Mây Lạnh Pub', 'happy hour 17–20h', '#22160e', '#ffd27a', 'gold'],
  ] },
  lodging: { share: 0.12, names: [
    ['Homestay Gác Sương', 'phòng nghỉ · dorm', '#f4efe6', '#6b3d2a', 'lightbox'],
    ['Fernhill Hostel', 'dorm · tours · bar', '#2a4a6a', '#ffffff', 'blade'],
    ['Khách Sạn Đồi Mây', 'hotel ★★', '#ffffff', '#b0261c', 'lightbox'],
    ['Pinewood Guesthouse', 'rooms · rooftop', '#3b2a1e', '#f5e3c0', 'blade'],
  ] },
  tour: { share: 0.08, names: [
    ['Highland Loop Tours', 'bus · train · motorbike tours', '#f2c200', '#1a1a1a', 'board'],
    ['Thuê Xe Máy Hai Bánh', 'motorbike rental · bicycles', '#1f6fb2', '#ffffff', 'lightbox'],
  ] },
  souvenir: { share: 0.08, names: [
    ['Cacao Đồi', 'chocolate · cacao bean to bar', '#4a2a1a', '#f3d9b5', 'lightbox'],
    ['Quà Lâm Viên', 'mứt · atiso · đặc sản', '#b0261c', '#fff3c4', 'lightbox'],
  ] },
  other: { share: 0.05, names: [
    ['Ink Pine Tattoo', 'tattoo · piercing', '#0f0f0f', '#e0e0e0', 'neon'],
    ['Đàn Gỗ Guitar', 'nhạc cụ · guitar · ukulele', '#f08a1c', '#ffffff', 'lightbox'],
  ] },
  shuttered: { share: 0.05, names: [] },
};

// Famous venues (NOTES §11.1/§11.2) with their real names (user-approved). `real` = research reference id.
// Massing, fronts and sign layouts are approximations; placement is by s + side (or side road), not surveyed.
// December 2026 state (references/21_truong_cong_dinh/AREA_2026.md §2 + the verification pass §10): only venues with a
// V verdict (independent second source) carry a real name; `area` = AREA_2026 label. Positions come from OSM nodes /
// footprints or from house-number order (`pos: 'inferred'`). `ids` pins a venue to its mapped OSM footprint
// (AREA_2026 §10 point-in-polygon check). `keepType`: a colonial house converted to a café / bar keeps its villa
// grammar and opens only the street ground floor. `hours` [open, close] (close > 24 = past midnight) drive the
// open-bay / shutter state (arch.js _openBay); `hoursSrc` says where they come from — 'inferred' = category default
// guessed, not sourced. Façades of the 2026 venues are mostly unknown (AREA_2026 §7): generic fronts, text-only signs.
export const VENUES = [
  // ---- upper leg, R side (even numbers)
  // VIDEO QEwy90 (Aug 2026) 11:17-11:22: this frontage (R side just below the crest) is closed roller shutters with
  // graffiti and a grey corrugated hoarding at ~21:00. Gu Coffee (OSM check_date 2026-01-23) is NOT seen in the video, so
  // the lot is shown closed/shuttered; the Gu name is kept here for the record only (status Dec 2026 UNKNOWN).
  { key: 'gu_coffee', real: 'AREA TCD-R02 / video 11:17-11:22', ids: [1303227323], s0: 14, s1: 25, side: 'R', kind: 'shuttered', keepType: true, graffiti: true, video: 'closed: graffiti shutters + hoarding (Aug 2026)',
    name: 'GU COFFEE', sub: 'cà phê · 02 Trương Công Định', bg: '#efe6d2', fg: '#3a2414', style: 'board', hours: [7, 22.5], hoursSrc: 'inferred' },   // V: OSM n13478520201 (check_date 2026-01-23) inside w1303227323; look L
  // 08 TCĐ = "Saigon Chill" bar front with a "Last Stop Bar" board above (video QEwy90 12:27-12:32, H): red-framed, fully
  // glazed ground floor (small-pane glazed doors), dark-red fascia with the name + house number. Text only, the gold
  // "S" emblem is a logo and is not reproduced. Upper-floor colour and pane count are approximate (M).
  { key: 'last_stop_bar', real: 'AREA TCD-R08 / video 12:30', ids: [1303227324], s0: 28, s1: 38, side: 'R', kind: 'bar', keepType: true, front: 'redGlass',
    name: 'SAIGON CHILL', sub: '08 TRƯƠNG CÔNG ĐỊNH', bg: '#4a0a0c', fg: '#f4f1ea', style: 'lightbox',
    upper: { name: 'LAST STOP BAR', sub: '', bg: '#f4f1ea', fg: '#1a1a1a', style: 'lightbox', w: 2.2, h: 0.7, at: 0.12 },
    hours: [20, 26], hoursSrc: 'FB job ads (shifts 20/21:00-02:00), AREA §10.2; lit at ~21:00 in video 12:30' },   // V name/no./status; lot pairing by number only (L)
  // R side between 08 and the link junction (video 11:30-11:35, 12:10, 12:27; H for names/state, M for the lot): Hoa Hạnh
  // Handmade (folding grille shut at ~21:00) and Tinh Dầu Đà Lạt (dark awning, stone-clad pier, open, plants). No mapped
  // footprint: hand-placed INFERRED lot (arch.js _upperCornerPoly), 3 storeys (count M).
  { key: 'tinh_dau', real: 'video 11:32, 12:10 (R, uphill corner of the link)', build: 'upperCorner', side: 'R', kind: 'souvenir', levels: 3, pair: 'hoa_hanh', wall: [0.95, 0.94, 0.9], awning: 'dark',
    name: 'Tinh Dầu Đà Lạt', sub: 'Dalat Natural Essential Oils', bg: '#1c1c1a', fg: '#f2efe6', style: 'lightbox', hours: [8, 22.5], hoursSrc: 'inferred; open at ~21:00 in the video',
    goods: [[0.85, 0.7, 0.35], [0.4, 0.55, 0.3], [0.92, 0.9, 0.85], [0.6, 0.35, 0.2]] },
  { key: 'hoa_hanh', real: 'video 11:30, 12:27 (R, grille shut)', build: 'pairHalf', side: 'R', kind: 'shuttered', grille: true,
    name: 'Hoa Hạnh Handmade', sub: 'handmade shop', bg: '#f2f2ee', fg: '#222222', style: 'board' },
  // split-stone corner building on the TBH-link corner (4 storeys, rounded corner, mint glazing) + the original
  // soy-milk shop a few metres up the link (white lightbox fascia, tile eave, red-stool crowd at night)
  // VIDEO QEwy90 11:35-11:52 (H): 3 storeys (GF + 1F clad in rough grey-brown rubble stone, curved corner at the link
  // junction; 2F white render behind a white slab edge), big glazed windows, mint-green framed glazed GF, white lower-case
  // "tyna" over the door, gold "Hoa Sữa" neon on the stone at 1F, a GrabFood light box ("tyna gần bạn hơn") on the link
  // face; 30-40 red + blue plastic stools on the pavement round both faces at ~21:00. Signs are TEXT only (no logos).
  // Hours: sources say 07:00-17:00, but the video shows it lit and staffed at ~21:00 (Aug 2026) -> closing 23 (inferred).
  { key: 'stone_corner', real: '§11 #1a / AREA TCD-R14 / video 11:40', s0: 49, s1: 62, side: 'R', kind: 'cafe', build: 'stoneCorner', levels: 3,
    name: 'tyna', sub: 'coffee club', bg: '#4c463f', fg: '#ffffff', style: 'lightbox', hours: [7, 23], hoursSrc: 'AREA §10.2 07:00-17:00; video 11:40 lit at ~21:00 (close 23 inferred)',
    stone: [0.9, 0.85, 0.77], glazing: [0.46, 0.68, 0.52], stools: 36, stoolCols: [[0.78, 0.08, 0.06], [0.78, 0.08, 0.06], [0.78, 0.08, 0.06], [0.16, 0.3, 0.7]],
    neon: { name: 'Hoa Sữa', sub: '', bg: 'transparent', fg: '#f6c445', style: 'neon' },   // gold script straight on the stone, no panel (11-40 / 11-45)
    grab: { name: 'tyna gần bạn hơn', sub: 'GrabFood · đặt ngay', bg: '#e8f4ee', fg: '#0f7a46', style: 'lightbox' } },   // V: tax registry, Foody, IG (2026)
  // video 11:52-12:05: white lightbox fascia with gold script, yellow vertical blade, teal walls above, open counter (H)
  { key: 'soy_shop', real: '§11 #1b / AREA LINK-W1 / video 11:55', road: 99661293, roadSide: -1, kind: 'cafe', eave: true, stools: 10, wall: [0.36, 0.64, 0.62], blade: { name: 'Quán Hoa Sữa', sub: '', bg: '#f5c400', fg: '#b3121a', style: 'lightbox' },
    name: 'Hoa Sữa', sub: 'since 1980 · sữa đậu nành · bánh', bg: '#ffffff', fg: '#e0a000', style: 'lightbox', hours: [16, 23], hoursSrc: 'lamdong360 (16:00-23:00), AREA §10.2' },   // Quán Hoa Sữa (OSM n6423288385)
  { key: 'labata', real: 'AREA TCD-R20', ids: [1511015605], s0: 66, s1: 72, side: 'R', kind: 'souvenir', keepType: true,
    name: 'LABATA', sub: 'handmade shop · 20', bg: '#f4efe6', fg: '#4a3a2a', style: 'board', hours: [8, 22.5], hoursSrc: 'OSM n13810749802 opening_hours 08:00-22:30',
    goods: [[0.85, 0.78, 0.62], [0.6, 0.42, 0.28], [0.75, 0.3, 0.25], [0.45, 0.55, 0.4], [0.92, 0.9, 0.85]] },   // V: OSM way + node 2026-05-09
  { key: 'dalat_music', real: 'AREA TCD-R22 / §11.2 #7', s0: 72, s1: 78, side: 'R', kind: 'other',
    name: 'DALAT MUSIC', sub: 'nhạc cụ · guitar · 22', bg: '#f08a1c', fg: '#ffffff', style: 'lightbox', hours: [8, 22], hoursSrc: 'inferred',
    goods: [[0.7, 0.45, 0.22], [0.55, 0.32, 0.16], [0.15, 0.12, 0.1], [0.85, 0.62, 0.35]] },   // V pos: OSM n12767880501 (2026-05-09); orange sign NOTES §11.2 #7
  { key: 'charred_grill', real: '§11 #7 / AREA TCD-R24', ids: [1446638046], s0: 74, s1: 88, side: 'R', kind: 'bar', front: 'charred',
    name: 'Gemination', sub: 'eatery & bar', bg: '#0c0c0c', fg: '#d9a640', style: 'gold', hours: [10, 25], hoursSrc: 'inferred (eatery & bar)' },   // V: OSM n7108557488 inside w1446638046 (2026-05-09)
  { key: 'phuc_long', real: 'AREA TCD-R30', s0: 98, s1: 106, side: 'R', kind: 'cafe',
    name: 'PHÚC LONG', sub: 'coffee & tea · 30', bg: '#f4efe6', fg: '#1e3a26', style: 'lightbox', hours: [7, 22.5], hoursSrc: 'inferred' },   // V: lamdong360 registry Số 30; chain colours NOT copied (text only)
  { key: 'moi_craft_beer', real: 'AREA TCD-R38', s0: 124, s1: 132, side: 'R', kind: 'bar',
    name: 'MƠI CRAFT BEER', sub: 'bia tươi · Hint & Latino tầng 3 · 38', bg: '#141210', fg: '#f0c870', style: 'gold', hours: [10, 25], hoursSrc: 'inferred' },   // V: IG moi.dalat, TikTok Hint, OSM 2026-11-24
  { key: 'only_matcha', real: 'AREA TCD-R40', s0: 138, s1: 145, side: 'R', kind: 'cafe', pos: 'inferred',
    name: 'ONLY MATCHA', sub: 'matcha · 40B', bg: '#e9efe0', fg: '#2f5a2a', style: 'board', hours: [7.5, 18], hoursSrc: 'posts Dec 2026 (7:30-18:00), AREA §10.2' },   // V status; position by number (L)
  { key: 'fork_house', real: '§11 #3 / AREA TCD-R42 / OWNER_fork_house_now_night.webp', s0: 163, s1: 176, side: 'R', kind: 'bar', build: 'forkHouse',
    name: 'TRẠM MEN', sub: 'ĐÀ LẠT CRAFT BEER', bg: '#0c0c0c', fg: '#e8d3a0', style: 'gold', plate: '42', hours: [10, 26], hoursSrc: 'OWNER CONFIRMED 17/12/2026: the fork house is TRẠM MEN (r9-r14 called it NOBAR from the photo caption); hours from tramMen2026 10:00-02:00' },   // V (H): moved here Aug-Sep 2026
  { key: 'chocoland', real: 'AREA TCD-R46', s0: 178, s1: 190, side: 'R', kind: 'souvenir', pos: 'inferred', noAwning: true, levels: 2,   /* ARCH-TRAMMEN 18/12: 2 storeys in the fork photo and lasay_vid2_f01 (was 4 from OSM) */   // gate g3 (b): its timber canopy sat over the miy_y2 camera where the owner photo shows sky
    name: 'VIETNAM CHOCOLAND', sub: 'organic chocolate atelier · 46', bg: '#f2efe8', fg: '#3a2a1c', style: 'lightbox', hours: [8, 22], hoursSrc: 'inferred',
    goods: [[0.35, 0.2, 0.12], [0.5, 0.3, 0.16], [0.85, 0.7, 0.45], [0.7, 0.15, 0.12], [0.92, 0.88, 0.8]] },   // V: FB 1/9 + 5/10/2026 (opened Sept 2026); position M
  // ---- lower leg / east hook, R side
  { key: 'kiri_izakaya', real: 'AREA TCD-R76 (ex Fog Bar)', s0: 268, s1: 280, side: 'R', kind: 'restaurant',
    name: 'KIRI IZAKAYA', sub: 'izakaya · 76 Trương Công Định', bg: '#1a1410', fg: '#f3e6c8', style: 'board', hours: [11, 23], hoursSrc: 'inferred' },   // V: VnGuide, Tripadvisor, registry 76; took over the Fog Bar premises (M)
  { key: 'bicycle_up', real: 'AREA TCD-R82', ids: [1304439935], s0: 284, s1: 293, side: 'R', kind: 'cafe', keepType: true,
    name: 'BICYCLE UP', sub: 'specialty coffee & antiques · 82', bg: '#efe6d2', fg: '#2a2a2a', style: 'board', hours: [7.5, 22], hoursSrc: 'inferred' },   // V status (IG/FB Dec 2026); footprint pairing M (node 6.7 m outside)
  { key: 'corner_party_bar', real: '§11 #8 / AREA TCD-R68', s0: 300, s1: 319, side: 'R', kind: 'bar', front: 'ochreTimber', plinth: 0.8,
    name: 'B21', sub: 'BAR · 68 Trương Công Định', bg: '#3a2414', fg: '#fff4d6', style: 'gold', festoon: true, hours: [15, 25], hoursSrc: 'gemination.vn list 15:00-01:00' },   // status M, corner position M/L (AREA §10.1 #10)
  // SURROUNDINGS.md req. 7, opposite Nos. 67-73 (text only): tailor board (V1 466 s right edge, V2 340 s "Trang Tailor"), optician
  // (V1 474 / 478 s right: black / gold sign "Kính ANH I...", orange box fascia "OPTI..."). Lot pairing by order along the street: INFERRED.
  { key: 'thao_trang', real: 'SURROUNDINGS.md #7 (R, opp. 67)', s0: 217, s1: 225,   /* g25: swapped with kinh_anh (OWNER1812_08: the optician faces the OTR stair) */ side: 'R', kind: 'souvenir', wall: [0.93, 0.9, 0.8],
    name: 'Thảo Trang Tailor', sub: '', bg: '#1c1a18', fg: '#d8b25a', style: 'gold', hours: [8, 21], hoursSrc: 'inferred',
    goods: [[0.2, 0.22, 0.3], [0.85, 0.82, 0.75], [0.5, 0.15, 0.15], [0.3, 0.3, 0.3]] },
  { key: 'kinh_anh', real: 'SURROUNDINGS.md #7 (R, opp. 71); 05_on_the_rocks/img/OWNER1812_08 (seen from the OTR stair foot)', s0: 207, s1: 215, side: 'R', kind: 'souvenir',
    name: 'Kính ANH LỢI', sub: 'TRƯƠNG CÔNG ĐỊNH - ĐÀ LẠT', bg: '#f1ead6', fg: '#7a4a1e', style: 'board', layout: 'optic',   /* g25: cream board, logo + OPTIC, script Kính, big ANH LỢI, address line (OWNER1812_08) */ hours: [8, 21.5], hoursSrc: 'inferred; lit in V1 474 s',
    goods: [[0.15, 0.15, 0.15], [0.85, 0.85, 0.88], [0.75, 0.6, 0.3], [0.9, 0.45, 0.1]] },
  // ---- L side (odd numbers)
  // ---- L side from the video (QEwy90 11:25-11:35, 12:10-12:25, H for names / order / open state; footprint pairing M):
  // Ấp (hôtel & bière, folding grille shut, lanterns), Góc Của Nhỏ (plush-toy shop), [grille shut], Mellow 13 (cream
  // fascia, striped window awning, yellow colonial upper), Thiên Long Farm 15 (dark-green sign, pink-red upper), NGỦ
  // (timber front) + The Choco 19 (one footprint), then a shoe shop under Jolie Hotel (white, ornate balcony).
  // Storeys from the video override the OSM levels on these lots (video 12:10-12:17: 2-storey row; Jolie 3).
  { key: 'ap', real: 'video 12:35-12:40 (L, near the mouth)', s0: 3, s1: 9, side: 'L', kind: 'bar', front: 'grille', lanterns: 'paper',
    name: 'ẤP', sub: 'HÔTEL & BIÈRE', bg: '#f2efe8', fg: '#2a2a2a', style: 'board', hours: [16, 23], hoursSrc: 'video 12-37_5 (~21:00): grille drawn across the left part, right part open on the lit room (tcd-stageC); close 23 INFERRED' },
  { key: 'goc_cua_nho', real: 'video 11:20-11:27 (L)', s0: 9, s1: 15, side: 'L', kind: 'souvenir',
    name: 'Góc Của Nhỏ', sub: '', bg: '#1b2a4a', fg: '#ffffff', style: 'lightbox', hours: [8, 22.5], hoursSrc: 'inferred; open at ~21:00 in the video',
    goods: [[0.95, 0.82, 0.86], [0.92, 0.92, 0.9], [0.85, 0.3, 0.3], [0.62, 0.78, 0.92], [0.98, 0.9, 0.6]] },
  { key: 'l_grille', real: 'video 11:25 (L, folding grille shut)', ids: [1303249018], side: 'L', kind: 'shuttered', levels: 2 },
  { key: 'mellow', real: 'video 11:30-11:32, 12:25 (L, No. 13 plate)', ids: [1303249020], side: 'L', kind: 'souvenir', levels: 2, wall: [0.93, 0.8, 0.5], awning: 'stripe',
    name: 'Mellow', sub: '13', bg: '#f3ead2', fg: '#e07a1a', style: 'board', hours: [8, 22.5], hoursSrc: 'inferred; open at ~21:00 in the video',
    goods: [[0.95, 0.88, 0.7], [0.85, 0.55, 0.35], [0.98, 0.95, 0.9], [0.7, 0.5, 0.3], [0.9, 0.6, 0.6]] },
  { key: 'thien_long', real: 'video 11:30-11:35, 12:15-12:22 (L, No. 15)', ids: [1303249021], side: 'L', kind: 'souvenir', levels: 2, wall: [0.8, 0.45, 0.42],
    name: 'THIÊN LONG FARM', sub: 'chuyên cung cấp dâu tây New Zealand · 15', bg: '#10382a', fg: '#ffffff', style: 'lightbox', hours: [7.5, 22.5], hoursSrc: 'inferred; open at ~21:00 in the video',
    goods: [[0.8, 0.12, 0.12], [0.3, 0.55, 0.25], [0.95, 0.9, 0.8], [0.9, 0.55, 0.2], [0.6, 0.2, 0.4]] },
  { key: 'ngu', real: 'video 12:10-12:20 (L, shares w1303249019 with The Choco)', build: 'pairHalf', side: 'L', kind: 'cafe', front: 'timber', nameSrc: 'AREA 10.1 item 8 = NGỰ (No. 17); video 12:15 sign reads NGỰ/NGỦ (diacritic unclear), sub read off video',
    name: 'NGỰ', sub: 'gọi thanh tao, trao ý vị', bg: '#5a3a22', fg: '#f6efe2', style: 'board', hours: [8, 22.5], hoursSrc: 'inferred; open at ~21:00 in the video',
    goods: [[0.92, 0.9, 0.85], [0.75, 0.6, 0.45], [0.55, 0.42, 0.3], [0.85, 0.8, 0.7]] },
  { key: 'the_choco', real: 'AREA TCD-L19', ids: [1303249019], s0: 44, s1: 56, side: 'L', kind: 'souvenir', keepType: true, pair: 'ngu', pairFirst: true, levels: 2, wall: [0.95, 0.93, 0.88],
    name: 'THE CHOCO', sub: 'chocolate · 19 Trương Công Định', bg: '#3a2416', fg: '#f3d9b5', style: 'lightbox', hours: [8, 22], hoursSrc: 'inferred',
    goods: [[0.35, 0.2, 0.12], [0.55, 0.32, 0.18], [0.9, 0.82, 0.62], [0.75, 0.2, 0.15]] },   // V: lamdong360 registry Số 19; footprint shared with 17 (NGỰ), AREA §10.1 #8
  { key: 'jolie', real: 'video 12:10-12:17 (L, "Jolie Hotel" board on the white 3-storey; shoe shop GF, name partly read -> generic)', s0: 57.5, s1: 63.5, side: 'L', kind: 'souvenir', levels: 3, wall: [0.95, 0.94, 0.9], balcony: 'ornate',
    name: 'GIÀY', sub: 'shoes · bảo hành', bg: '#ffffff', fg: '#c01818', style: 'lightbox', hours: [8, 22], hoursSrc: 'inferred; open at ~21:00 in the video',
    upper: { name: 'Jolie Hotel', sub: '', bg: '#f4efe6', fg: '#6a5a3a', style: 'board', w: 2.6, h: 0.6, floor: 2 },
    goods: [[0.2, 0.2, 0.22], [0.9, 0.9, 0.88], [0.55, 0.35, 0.2], [0.75, 0.2, 0.2]] },
  { key: 'ganesha', real: 'AREA TCD-L27', ids: [1314373900], s0: 63, s1: 71, side: 'L', kind: 'restaurant',
    name: 'GANESHA', sub: 'indian restaurant · tourist information · 27', bg: '#7a1b10', fg: '#ffe2a0', style: 'lightbox', hours: [10, 22.5], hoursSrc: 'inferred' },   // V pos: OSM n4442176289 (2026-12-02)
  { key: 'ci_cocktail', real: 'AREA TCD-L31 (closed)', s0: 76, s1: 82, side: 'L', kind: 'shuttered' },   // status L-M (Google "permanently closed"; no 2026 activity)
  { key: 'black_box_bar', real: '§11 #10 / AREA TCD-L49A', s0: 123, s1: 131, side: 'L', kind: 'bar', front: 'timber',
    name: 'WOODY', sub: 'CLASSIC BAR · 49A', bg: '#0b0b0b', fg: '#ffffff', style: 'lightbox', hours: [16, 24], hoursSrc: 'NOTES §11.2 #10 (16:00-00:00)' },   // V
  { key: 'olive_restaurant', real: '§11 #6 / AREA TCD-L51', s0: 141, s1: 148, side: 'L', kind: 'restaurant', lanterns: 'rattan',
    name: 'Góc Hà Thành', sub: 'RESTAURANT · 51 Trương Công Định', bg: '#8a7a2c', fg: '#3a2412', style: 'board', hours: [9, 22], hoursSrc: 'inferred' },   // V: No. 51, side L (M+), moved from R (AREA §1.3)
  { key: 'oxblood_cafe', real: '§11 #9 (Peace Café, status L)', s0: 152, s1: 158, side: 'L', kind: 'cafe', front: 'oxblood',
    name: 'café', sub: 'tours · travel info · breakfast', bg: '#f2c200', fg: '#2a1a10', style: 'blade', hours: [7, 22], hoursSrc: 'inferred' },   // real name dropped: Peace Café not confirmed for 2026 (AREA §0 #7, §10.2)
  { key: 'ryuu', real: 'AREA TCD-L53', s0: 146, s1: 152, side: 'L', kind: 'other', pos: 'inferred',
    name: 'RYUU CAFE', sub: 'café lầu 2 ↑ · 53', bg: '#101418', fg: '#e8e8e8', style: 'lightbox', hours: [8, 22], hoursSrc: 'inferred',
    goods: [[0.85, 0.85, 0.82], [0.75, 0.62, 0.3], [0.3, 0.3, 0.32]] },   // V: café on lầu 2 above a jewellery shop (GF = goods)
  { key: 'nobar', real: 'AREA TCD-L63; r14: next-door lot to the fork house (INFERRED), facade unknown -> no sign until ARCH-SCOUT finds it', build: 'held', s0: 160, s1: 167, side: 'L', kind: 'bar',
    name: 'NOBAR', sub: 'contemporary & original cocktails · 61-63', bg: '#0c0c0c', fg: '#e8e0d0', style: 'neon', hours: [19, 25.5], hoursSrc: 'IG bio 19:00-01:30' },   // V
  { key: 'senso', real: 'AREA TCD-L65', s0: 168, s1: 176, side: 'L', kind: 'cafe',
    name: 'SENSO CAFE', sub: 'coffee · 65', bg: '#f4efe6', fg: '#3a2a1a', style: 'board', hours: [7, 22], hoursSrc: 'inferred' },   // V (M): lamdong360 registry Số 65
  { key: 'miyaen', real: 'AREA TCD-L67 / SURROUNDINGS.md #5', ids: [1304439931], s0: 178, s1: 200, side: 'L', kind: 'cafe', facade: 'miyaen', keepType: true, roofPitch: 0.48, pave: 0.65, upU: 9.3, lightsFrom: 16.5, roofKind: 'hip', roofCol: [0.13, 0.14, 0.16],   // r14 (ARCH-MIYAEN request): steep dark-slate HIP main roof, ridge ~9.7 m / eave ~6.6 m above the paving; chimney from _pitched (hip)
    wall: [0.95, 0.94, 0.9],   // r7: pinned to the footprint at the 69 uphill corner (SURROUNDINGS: frontage ends at (-294.6, -208.1)); façade V2 318 / 322 s
    name: 'MIYAEN', sub: 'the matcha house · 67', bg: '#1d2a44', fg: '#d8b25a', style: 'gold', hours: [8, 22], hoursSrc: 'FB page 08:00-22:00' },   // V (H name/no./status); façade NOT modelled (half-timber, slate roofs: open item)
  // No. 71, downhill of the On The Rocks gap (references/05_on_the_rocks/SURROUNDINGS.md req. 1: V1 I2XozMeEYxE 474 / 478 s,
  // V2 jmGhUlm3IxE 340 s, OWNER_entrance_bluehour): hotel, long dark-green fascia, open light lobby, dark-brown upper floors.
  // Slot = the inferred infill lot at s ~220 (position M); Nếp (No. 79) moved further downhill (no frame shows it beside 69).
  { key: 'an_nhan', real: 'No. 71 / SURROUNDINGS.md #1', s0: 218.5, s1: 223, side: 'L', kind: 'lodging', pos: 'inferred', wall: [0.92, 0.91, 0.88], room: 'garage', maxD: 13, levels: 4, noBalc: true,   /* g22: flat front, no balconies (ref anNhan_mexican crop) */
    at: { s0: 209.85, s1: 215.5, set: 3.0, D: 10 },   // g27b (ARCH-TRAMMEN2): uphill end 0.45 m nearer OTR (ARCH-OTR narrowed the cage's 71-side end; 06 re-solved: plate/pole/garage sat +0.3-0.5 m downhill)   // g21b: 0.6 m back uphill (gate g21 N-D2b; the No. 71 strip is now 0.85 m)   // g21: re-seated 1.5 m downhill (ARCH-OTR 18/12): the No. 71 dark-brown strip (arch _anNhanDress) + the meter-box pole sit between it and the OTR cage (s 209.2)
   // ARCH-TRAMMEN 18/12: owner day ref anNhan_mexican = white 4-storey with roof balustrades abutting the OTR cage on the street line (lot re-seated in arch _otrDownhill); was red brick, set back
    name: 'KHÁCH SẠN 24/24 AN NHÀN', sub: '', bg: '#1f4a2e', fg: '#f3e9b0', style: 'lightbox', hours: [0, 24], hoursSrc: '24/24 in the name; lobby lit at night (V1 474 s)' },
  // SURROUNDINGS.md req. 2 (V1 474 / 478 s, V2 331 / 340 s): next lot downhill of 71; shut at night in V1 (green roller shutter), pink GF
  // fascia MEXICAN / BURGER TACOS, dark-green 1F glazing, gold CAFETERIA above it. House no. 73 INFERRED; lot hand-placed (arch _otrDownhill).
  { key: 'mexican', real: 'No. 73? / SURROUNDINGS.md #2', build: 'otrDownhill', s0: 216.2, s1: 222.5, side: 'L', kind: 'shuttered', wall: [0.94, 0.91, 0.82], levels: 4,   // ARCH-TRAMMEN 18/12: 4 storeys and right after An Nhàn (owner day ref); was s0 225, levels 3
    shutter: [0.2, 0.42, 0.3], glaze1: [0.08, 0.22, 0.15],
    name: 'MEXICAN', sub: 'BURGER TACOS', bg: '#e8628f', fg: '#ffffff', style: 'board', hours: [0, 0], hoursSrc: 'shut at night in V1 474 s; day hours unknown',
    upper: { name: 'CAFETERIA', sub: '', bg: '#10291c', fg: '#d8b25a', style: 'gold', w: 4.6, h: 0.7,   /* g51: ~1.8x (was 0.5x of the ref) */ floor: 1, dy: 2.5 } },
  { key: 'nep', real: 'AREA TCD-L79', s0: 226, s1: 245, side: 'L', kind: 'restaurant', pos: 'inferred',
    name: 'NẾP... ASIAN KITCHEN & BAR', sub: "Bao Bei · Jin's Kitchen · Muối Mè · Sumiya · 79", bg: '#2a1a12', fg: '#f0d8a8', style: 'gold', hours: [10, 23], hoursSrc: 'theoneco.vn / FB 10:00-23:00' },   // V use/no./status; position inferred, façade unknown
];

// ---------------------------------------------------------------------------------------------------------------------
// PROPORTIONS (tcd-proportions, 2026-12-15; owner: "tỉ lệ nhà và bản hiệu ko đúng"; spec references/32_tcd_realism/
// PROPORTIONS_FIX.md, result table references/21_truong_cong_dinh/PROPORTIONS_RESULT.md). arch.js cuts every TCĐ / TBH
// street frontage into nhà ống lots: the LOTS table below where the video gives evidence, PROP_DEFAULTS elsewhere.
// Heights are metres above the shop floor. Values were read on the proportion grid (QA.gridSbs, locked cameras of
// CAMERAS.md) by unprojecting the video guides onto the game facade planes (vm_1215 = best camera match, used for the
// metric values) and by pixel ratios on near-frontal frames (12-15, 12-20, 11-20, 11-27_5, 11-30). They are TARGETS
// that match the grid, not surveyed measurements. Confidence per field: H = clear in >= 2 frames / on the grid,
// M = one frame or ratio only, L = inferred (no evidence; spec default).
//
// GF model: opening head opH, fascia from the opening head up to opH + sign.h (it sits ON the opening head, no dead wall
// between), GF storey gH = clamp(opH + sign.h + 0.2, 3.6, 4.4): a fascia taller than that overlaps the 1F front
// (video: Thiên Long, Mellow, Góc Của Nhỏ boxes cover the 1F slab edge) and the 1F windows sit above it.
// Spec default "GF 3.3-3.5" was NOT used: on the grid every filmed GF opening head lands at 2.9-3.1 m with a 0.7-2.3 m
// fascia above it (vm_1215: Thiên Long 3.08 / 5.40, NGỰ 3.14, The Choco 3.07), which a 3.5 m GF cannot hold.
export const PROP_DEFAULTS = {
  lotMin: 3.5, lotMax: 5.5,   // nhà ống lot width range when a frontage has no LOTS entry (spec §3)
  opH: 2.95, uH: 3.0,         // GF opening head (video 2.8-3.2), upper storeys (spec 2.9-3.1)
  sign: { h: 1.0, d: 0.25, type: 'fascia' },   // fascia box: h 0.9-1.2, depth 0.15-0.35 with side returns (spec §2); width = lot - 0.2
  pier: 0.22,                 // pier each side of the GF opening (opening ~85-95 % of the lot width, video)
  crestFloors: [2, 3],        // filmed crest (TCĐ s < 66) lots without their own value: 2-3 storeys (video: "mostly 2-3 + roof terrace")
  maxFloors: 4,               // elsewhere on TCĐ / TBH: OSM / inferred levels capped (the 5-storey inferred plots read too tall)
};
// LOTS: frontage table of the filmed stretch. side R/L (facing downhill), s0..s1 = party walls in metres along TCĐ from Khu Hòa
// Bình (same s as VENUES); a lot may span two OSM footprints (the slivers take the lot's colour and storeys, the sign and
// the opening stay on the main part). key = VENUES key or null (unnamed lot: shut on the crest, no invented name).
// opH / sign.h / floors / wall per lot; src = frame(s) or grid view; conf per field {w: party walls, h: heights, f: floors}.
export const LOTS = [
  // ---- L side (odd numbers), uphill -> downhill
  { side: 'L', s0: 3.7, s1: 8.4, key: 'ap', floors: 3, opH: 3.15, sign: { h: 0.7, d: 0.12, type: 'board' }, wall: [0.93, 0.92, 0.88],
    conf: { w: 'L', h: 'M', f: 'M' }, src: 'video 12-35..12-40 (grille, lanterns); inferred infill lot, position not matched (vm_1237 camera off, see RESULT). tcd-stageC: opH 2.9 -> 3.15 from 12-37_5: folding grille 300 px tall at x 545 vs the parked scooter in front of it (~1.15 m = 125 px at ~0.7 m nearer) -> grille ~3.1-3.2 m (M)' },
  // tcd-stageC (STAGEC_RESULT.md): the Góc box does NOT sit on the opening head. Left jamb, same vertical line, frame px:
  // 11-25: box 87-182 (95 px), white wall band 182-227 (45), opening 227-390 (163); 11-20: box 179-240 (61), band 240-265
  // (25), opening 265-380 (115). Ratios box / opening 0.58 / 0.53, band / opening 0.28 / 0.22 -> with opH 3.0: box 1.7 m
  // over a 0.75 m wall band, top at 5.45 m (the "2.5-3 m sign" on the vm_1125 grid = band + box). Was h 1.6 on the head.
  { side: 'L', s0: 8.4, s1: 14.4, key: 'goc_cua_nho', floors: 3, opH: 3.0, sign: { h: 1.7, d: 0.45, type: 'fascia', gap: 0.75 }, wall: [0.95, 0.95, 0.93],
    conf: { w: 'L', h: 'M', f: 'M' }, src: 'video 11-20 + 11-25 left-jamb px ratios (box 0.53-0.58, band 0.22-0.28 of the opening), 11-27_5; white 3 storeys' },
  { side: 'L', s0: 20.7, s1: 25.9, key: null, floors: 2, conf: { w: 'L', h: 'L', f: 'L' }, src: 'inferred: front part of OSM w1303249018 (10.9 m), not filmed clearly' },
  { side: 'L', s0: 25.9, s1: 31.2, key: 'l_grille', floors: 2, opH: 2.9, wall: [0.93, 0.8, 0.5], conf: { w: 'M', h: 'L', f: 'H' }, src: 'video 11-27_5, 12-10: grille bay under the yellow colonial (same 2-storey house as Mellow); s1 = Mellow party wall on vm_1215' },
  { side: 'L', s0: 31.2, s1: 37.6, key: 'mellow', floors: 2, opH: 3.0, sign: { h: 1.5, d: 0.45, type: 'fascia' }, conf: { w: 'H', h: 'M', f: 'H' }, src: 'vm_1215 grid walls 62/283 px -> s 31.2 / 37.6; 11-30 box sign ~0.5 of the opening' },
  { side: 'L', s0: 37.6, s1: 42.8, key: 'thien_long', floors: 2, opH: 3.08, sign: { h: 2.3, d: 0.3, type: 'fascia' }, conf: { w: 'H', h: 'H', f: 'H' }, src: 'vm_1215 grid: GF head 3.08, sign top 5.40 on the lot plane (9.3 m); 12-20 sign/opening 0.8' },
  { side: 'L', s0: 42.8, s1: 47.5, key: 'ngu', floors: 2, opH: 3.1, sign: { h: 1.6, d: 0.55, type: 'fascia' }, wall: [0.95, 0.94, 0.9], conf: { w: 'H', h: 'M', f: 'H' }, src: 'vm_1215 grid wall 745 px -> s 47.5; GF head 3.14; tiled pent sign 12-15 / 12-20' },
  { side: 'L', s0: 47.5, s1: 50.9, key: 'the_choco', floors: 2, opH: 2.85, sign: { h: 0.7, d: 0.2, type: 'fascia' }, conf: { w: 'H', h: 'M', f: 'H' }, src: 'vm_1215 grid walls 745 / 945 px -> s 47.5 / 50.9; GF head 3.07; thin fascia 12-15' },
  { side: 'L', s0: 50.9, s1: 57.8, key: 'jolie', floors: 3, opH: 3.0, sign: { h: 1.0, d: 0.25, type: 'fascia' }, conf: { w: 'M', h: 'L', f: 'H' }, src: 'vm_1215 wall 945 px = The Choco | GIÀY (white 3 storeys, ornate balcony, 12-10); rest of OSM w1303249019' },
  { side: 'L', s0: 57.9, s1: 62.9, key: null, floors: 3, conf: { w: 'L', h: 'L', f: 'L' }, src: 'inferred infill lot, beyond the vm_1215 frame' },
  // ---- R side (even numbers), uphill -> downhill
  { side: 'R', s0: 16.4, s1: 21.7, key: 'gu_coffee', floors: 2, opH: 2.9, sign: { h: 0.9, d: 0.12, type: 'board' }, conf: { w: 'L', h: 'L', f: 'M' }, src: 'video 11-17_5..11-22_5: graffiti shutters + hoarding, 1-2 storeys; OSM w1303227323 cut in two (inferred)' },
  { side: 'R', s0: 21.7, s1: 27.0, key: null, floors: 2, opH: 2.9, conf: { w: 'L', h: 'L', f: 'M' }, src: 'video 11-17_5: grey corrugated hoarding / shutters' },
  { side: 'R', s0: 27.0, s1: 31.9, key: null, floors: 2, opH: 2.9, conf: { w: 'L', h: 'L', f: 'M' }, src: 'inferred: uphill half of OSM w1303227324 (10 m), shut' },
  { side: 'R', s0: 31.9, s1: 36.9, key: 'last_stop_bar', floors: 2, opH: 2.9, sign: { h: 1.0, d: 0.3, type: 'fascia' }, conf: { w: 'M', h: 'M', f: 'H' }, src: 'video 12-27_5 / 12-30: red glazed front adjoins Hoa Hạnh (downhill half of w1303227324)' },
  { side: 'R', s0: 38.6, s1: 42.0, key: 'hoa_hanh', floors: 3, opH: 2.9, sign: { h: 1.4, d: 0.15, type: 'board' }, conf: { w: 'M', h: 'M', f: 'M' }, src: 'video 11-30 (big white board over the grille), 12-27_5' },
  { side: 'R', s0: 42.0, s1: 45.1, key: 'tinh_dau', floors: 3, opH: 2.9, sign: { h: 0.9, d: 0.25, type: 'fascia' }, conf: { w: 'M', h: 'M', f: 'M' }, src: 'video 11-32_5 (dark awning, white 3 storeys), 12-10' },
];

// basement bar names for the downhill "1 plot in 6" stairs (fictional)
export const BASEMENT_NAMES = ['Hầm Sương', 'The Burrow', 'Cellar 12', 'Dưới Dốc'];

// fork-apex house (NOTES §10, §11.2 #3) — INFERRED: no OSM footprint; position/size from frames, approximate.
// December 2026 (AREA_2026 §0 #1, §2.1, §10.2 TCD-R42, H): no longer the raspberry-pink "Nguyệt Vọng Lầu" / The Classic
// Pub (closed) but TRẠM MEN – Đà Lạt Craft Beer (moved here 26/08/2026; TikTok 2026-11-12, IG 2026-11-27). Same massing,
// terrace and steps; cream / sand stone-textured render (colour by eye from the frames, M), round-arched timber
// casements in the corner bay, a projecting glazed box window under it, gable letters, a vertical white neon line.
// Text only: the round emblem is a logo and is not reproduced. The pre-2026 look is kept as `nvl` (history).
export const FORK_HOUSE = { x: -266.5, z: -189.0, w: 9.0, d: 8.0, terrace: 0.6, steps: 4,
  day: [0.92, 0.89, 0.8], night: [0.86, 0.86, 0.8],   // t5 (ARCH-TRAMMEN): photo night render is neutral grey-cream (#b1ada0 wall, #d1d1c2 band), the game read warm #a07f5c
    // r10: pale cream-white stone render, stays pale under warm light   // r9: cream stone render lit warm at night (OWNER_fork_house_now_night.webp)   // cream-sand limewash (was pink day [0.65,0.34,0.36] / night [0.48,0.24,0.19])
  lattice: [0.80, 0.62, 0.22], door: [0.85, 0.66, 0.20], plate: '42', name: 'TRẠM MEN',
  // OWNER CONFIRMED 18/12/2026: TRẠM MEN is No. 42 TCĐ (plate '42' kept). "61-63" below is NOBAR's address (next door, held), not TRẠM MEN's.
  // r9 (owner 16/12, OWNER_fork_house_now_night.webp, caption "61-63 Truong Cong Dinh, P.1, 19:00-02:00" = NOBAR's address and
  // hours): the house now reads as NOBAR. Name INFERRED (no name readable in the photo); text only, the round wall disc is a logo
  // and is not reproduced. No gable letters / neon line / blade in the photo -> dropped. Trạm Men (2026-08) kept as history below.
  // r14 OWNER CONFIRMED (17/12/2026): the fork house is TRẠM MEN, not NOBAR. Text only, no logos: TRẠM MEN / ĐÀ LẠT CRAFT BEER on the
  // gable (parapet over the drum) and the vertical neon "BRING ON THE NIGHT" (TikTok @dalatstreet 12/11/2026, SCOUT_2026.md).
  // Typeface INFERRED: serif caps (Times New Roman: has the Vietnamese precomposed letters). Terrace props: nobarProps.js.
  // g19 (owner night 18/12): the lit gable face right of the bay runs on ~5 m past BRING ON THE NIGHT and the gable apex sits near the bay junction -> ext 3.0 -> 4.5 (day view: right foot ~3 m past BRING)
  // T2 (ARCH-TRAMMEN2 18/12): bayD = the faceted corner bay's diameter (g20a pose solve: Db 6-6.5 fits rms 19.5 vs 26 for 8; the gable apex sits over the bay's right junction). Face length kept o0..o0+D+ext.
  tramMen: { ext: 4.5, bayD: 6.5, topUp: 1.1, apexO: 7.7, balusters: true, name: 'TRẠM MEN', sub: 'ĐÀ LẠT CRAFT BEER', bg: '#0c0c0c', fg: '#e8d3a0', board: false, terrace: true, noParking: true, warmLit: true, gable: true, neon: 'BRING ON THE NIGHT', blade: null,
    menu: 'MENU', hoursText: '10:00–02:00', props: true },
  tramMen2026: { name: 'TRẠM MEN', sub: 'ĐÀ LẠT CRAFT BEER', bg: '#d6c6a4', fg: '#7a3c14', neon: 'BRING ON THE NIGHT', blade: 'ĐÀ LẠT · BEER · CRAFT', menu: 'MENU', hoursText: 'craft beer · 10:00–02:00' },
  pub: null,
  nvl: { name: 'NGUYỆT VỌNG LẦU', pub: { name: 'THE CLASSIC PUB', sub: 'CAFÉ · WHISKY BAR · 42' }, day: [0.65, 0.34, 0.36], night: [0.48, 0.24, 0.19] } };

// No. 69 (NOTES §11.2 #2): Drinkery Restaurant & Cocktail Garden (OSM n13811426701) at street level, On The Rocks
// in the basement (no OSM POI; TikTok #ontherocksdalat). Text only — the real round emblem is not reproduced.
export const OTR_NAMES = { garden: 'drinkery', gardenSub: 'restaurant & cocktail garden', bar: 'ON THE ROCKS', barSub: 'COCKTAIL BAR  ·  BASEMENT  ↓' };

// TBH breakfast strip (NOTES §11.2 #11): the six OSM POIs, each given to the street plot whose frontage contains it
// (arch.js _pickSign). Diacritics restored where OSM has plain ASCII (flagged). Styles: only No. 07's brown board with
// gold caps is seen in V2; the others use plain generic boards. V2-only shops (Liên 44, Bánh căn Nhà Cổ 42,
// Trang 15F, Giao Thời 11) have no position source, so they are NOT placed.
export const BREAKFAST = [
  { name: 'BÁNH CĂN CÂY BƠ', sub: '56 Tăng Bạt Hổ · 5h–12h', bg: '#ffffff', fg: '#c8201c', style: 'lightbox', x: -259.4, z: -196.8, src: 'OSM n7147596490 "Banh Can Cay Bo" (diacritics restored)' },
  { name: 'BÁNH CĂN TĂNG BẠT HỔ', sub: 'bánh căn', bg: '#ffffff', fg: '#c8201c', style: 'lightbox', x: -221.0, z: -197.0, src: 'OSM n7147596491 "Banh can Tang Bat Ho" (diacritics restored)' },
  { name: 'Tiệm bánh Cối Xay Gió', sub: '19 Tăng Bạt Hổ', bg: '#2a2018', fg: '#f0dca0', style: 'board', x: -234.4, z: -186.1, src: 'OSM n9865291073' },
  { name: 'BÁNH ƯỚT LÒNG GÀ', sub: '17 Tăng Bạt Hổ · 7h–18h', bg: '#ffffff', fg: '#1a5a2a', style: 'board', x: -225.9, z: -149.6, src: 'OSM n6152501985' },
  { name: 'BÁNH CĂN', sub: '07 Tăng Bạt Hổ', bg: '#5a3a22', fg: '#e8c050', style: 'board', x: -204.1, z: -164.0, src: 'OSM n7003724800; brown board with gold caps seen at No. 07 (V2)' },
  { name: 'Tam Doan', sub: 'bakery', bg: '#f2e6c8', fg: '#5a3a22', style: 'board', x: -206.4, z: -168.3, src: 'OSM n4004067950 (spelling as in OSM)' },
];
export const TBH_ROADS = [99660934, 407703283];

// B21-style corner bar extras (NOTES §11.2 #8): generic beer neon (no brand), approximation.
export const CORNER_BAR = { neon: ['★ BIA TƯƠI', 'cold beer · dj'], railing: true };

// Dốc Nhà Làng mural lane (NOTES §8, §11.2 #4): ORIGINAL procedural murals only (the real murals are not copied),
// on stone retaining walls along the Nguyễn Biểu alleys; red LED string at night. Approximate positions.
export const MURAL_LANE = { roads: [949889159, 1185942326], panels: 12 };

// Other verified TBH fronts placed like the breakfast strip (the street plot whose frontage contains the OSM point):
// La Lapine branch 2, 16 TBH (AREA_2026 TBH-N16 + §10.1 #5: opened Dec 2025; OSM n14304989225; "yellow arched awning
// and wall" per its own site, M, text only). Opening 06:30 per listings; closing time inferred.
export const TBH_POINTS = [
  { name: 'LA LAPINE', sub: 'bakery & coffee · 16 Tăng Bạt Hổ', bg: '#f2c94c', fg: '#4a2a14', style: 'board', kind: 'cafe', hours: [6.5, 22], x: -180.3, z: -167.5, src: 'OSM n14304989225; AREA_2026 TBH-N16' },
];

// LaSay wine bar, 44 Trương Công Định (owner Google listing 17/12/2026), ARCH-TRAMMEN. Fork-frame placement (a along TCĐ from
// the fork, o into the block): the infill gap between TRẠM MEN (a <= a0 + W = 19) and CHOCOLAND OSM 1314373899 (a >= ~29).
// Sizes from lasay_vid2_f01 (2026-10-27) scaled on the ~2.7 m folding grille, INFERRED +-0.4 m; colours read off the night
// frames (approximate). lightsFrom: Google listing "Opens 4 PM" (viewed 17/12/2026).
export const LASAY = {
  aL: 22.7, aR: 29.0, oT: 3.7, oF: 8.4, oB: 16.0,   // gate g14 L1: 6.3 m wide (No. 42's west wall 1.2 m east); L4: the terrace riser IS the street kerb (o 3.7, covers the 0.5 m archStreet strip), one riser
    // miy_y2s camera (a 27.4, o 5.75) now stands ON the terrace; _lasay keeps props out of its view
  terrH: 0.12, stepH: 0.17, gfH: 2.95, fasH: 1.85, upH: 2.1, topH: 2.6,
  awD: 0.7, awDrop: 0.2, balD: 0.6, eaveD: 0.45, doorW: 2.9, recess: 0.9, lightsFrom: 16,
  green: [0.07, 0.13, 0.09], awning: [0.86, 0.8, 0.6], upper: [0.7, 0.62, 0.48],   /* g44: 2F beige, rendered pure white at 0.88 */ eave: [0.1, 0.08, 0.06], tile: [0.7, 0.6, 0.48],
};
LASAY.doorA = LASAY.aR - 0.28 - 0.8 - 2.9 / 2;   // gate g19 L7: open front shifted to the CHOCOLAND side (vid2_f01 lit x 150-345)
