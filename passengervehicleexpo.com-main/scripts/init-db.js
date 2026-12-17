/* Creates tables and seeds them with the content of the original site plus the 2027 brochure.
 * Safe to re-run: each table is only seeded when it is empty (settings are upserted
 * without overwriting values edited in the admin). Pass --reset-content to wipe and reseed
 * content tables (registrations and admin users are never touched). */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool, q, one } = require('../src/db');

const ROOT = path.join(__dirname, '..');
const LEGACY = path.join(ROOT, 'original_site');
const L = (p) => `/legacy/${p}`; // legacy asset URL, replaced by Cloudinary URLs by migrate-media

// ---------------------------------------------------------------- settings
const S = [];
let sort = 0;
const set = (grp, key, label, value, type = 'text') => S.push({ grp, key, label, value, type, sort: sort++ });

set('Event', 'site_name', 'Event name', 'Passenger Vehicle Expo');
set('Event', 'edition', 'Edition', '3.0');
set('Event', 'event_year', 'Year', '2027');
set('Event', 'event_dates', 'Dates (display)', 'July 22, 23 & 24 – 2027');
set('Event', 'event_start', 'Start date (for countdown)', '2027-07-22', 'date');
set('Event', 'event_end', 'End date', '2027-07-24', 'date');
set('Event', 'event_hours', 'Show hours', '10:00 AM – 7:00 PM');
set('Event', 'venue', 'Venue', 'Hall 1, Chennai Trade Centre');
set('Event', 'venue_city', 'City', 'Nandambakkam, Chennai, Tamil Nadu');
set('Event', 'segments', 'Segments', 'BUS | VAN | CAR');
set('Event', 'total_stalls', 'Total stalls', '95');
set('Event', 'logo', 'Event logo', L('img/passenger-expo-logo-2027.png'), 'image');
set('Event', 'footer_logo', 'Footer logo (on dark background)', L('img/passenger-expo-logo-2027.png'), 'image');

set('Home', 'hero_kicker', 'Hero small text', 'Passenger Vehicle Expo 3.0');
set('Home', 'hero_title', 'Hero headline', 'Experience the Future of Mobility');
set('Home', 'hero_text', 'Hero text', 'Unlock your business potential by engaging with 1,00,000+ passenger vehicle owners — bus, van and car operators from across Tamil Nadu and South India — at Chennai Trade Centre.', 'textarea');
set('Home', 'hero_image', 'Hero background image', L('img/web_panner1.jpg'), 'image');
set('Home', 'hero_image_2', 'Hero second banner', L('img/web_panner2.jpg'), 'image');
set('Home', 'intro_title', 'Intro title', 'Your Journey, Our Commitment');
set('Home', 'intro_text', 'Intro text', 'Comfortable, reliable passenger vehicle transport is at the heart of everything we do, putting the well-being of passengers first. All Omni Bus Owners Association (AOBOA) is taking a lead along with industry-leading associations to create a new experience for travellers with the mantra “Your Journey, Our Commitment! Experience Safe Transportation in Tamil Nadu!”', 'textarea');
set('Home', 'about_image', 'Intro image', L('img/about.jpg'), 'image');
set('Home', 'recap_title', 'Previous edition title', 'Expo 2025 — A Landmark Event');
set('Home', 'recap_text', 'Previous edition text', 'Passenger Expo 2025 emerged as a landmark event for the passenger transport and mobility sector. The expo was inaugurated on 31st July 2025 by Hon’ble S. Sivasankar, Minister for Transport, and on the same day Hon’ble T.R.B. Rajaa, Minister for Industries, launched the Next-Gen Electric Buses — a historic highlight of the occasion.\n\nOver 6,000 bus operators participated in the three-day expo, making it one of the largest gatherings of its kind. The event featured product showcases, business conferences, expert seminars and networking sessions, offering a powerful platform for transport operators, manufacturers, suppliers, technology providers and government agencies to connect and collaborate.\n\nExpo 2025 was not just an exhibition — it was a celebration of progress, partnerships and the future of travel.', 'textarea');
set('Home', 'recap_image', 'Previous edition image', L('img/expo25/day1/morning/dayonemorning001.JPG'), 'image');
set('Home', 'why_tn_title', 'Why Tamil Nadu – title', 'Why Tamil Nadu');
set('Home', 'why_tn_text', 'Why Tamil Nadu – text', 'Chennai, one of the oldest metropolitan cities in India, has emerged as an automotive hub thanks to the policies of the state government, placing it on the world map as the “Detroit of Asia” with major automobile manufacturing units and allied industries around the city. Chennai is the base of 30% of India’s automobile industry.', 'textarea');
set('Home', 'market_title', 'Market – title', 'The Indian Bus–Car–Van Market');
set('Home', 'market_text', 'Market – text', 'The Indian bus, car and van market is a rapidly growing industry attracting investment from both domestic and international players, driven by increasing demand for passenger transportation and rising urbanisation.\n\nThe bus market is led by the intra-city segment, driven by demand for low-floor, air-conditioned buses with improved comfort, while the inter-city segment is gaining momentum with growing demand for luxury and comfortable travel options.', 'textarea');

set('About', 'about_event', 'About the event', 'The objective of the Passenger Vehicle Expo is to bring together the stakeholders of the passenger transportation industry to showcase and explore new products, technologies and services related to passenger travel. The expo provides a platform for industry professionals — transportation companies, manufacturers, suppliers, technology providers, government agencies and other relevant entities — to network, exchange ideas and stay updated on the latest trends and developments in the field.', 'textarea');
set('About', 'organiser_name', 'Organiser', 'All Omni Bus Owners Association (AOBOA)');
set('About', 'organiser_text', 'About the organiser', 'As the main sponsor of the Passenger Vehicle Expo, the All Omni Bus Owners Association (AOBOA) brings together all passenger vehicle owners to represent their rights and demands while taking care of the welfare of the people involved in the passenger vehicle sector — Omni Bus, Mofussil Private Buses, Car, Van, Mini Bus, Tourist Bus, College Bus, School Buses and Private Staff Vehicles.\n\nThe Association was established to serve as a bridge between the government and omnibus owners, facilitating the integration needed to improve service within the omnibus transport community. AOBOA successfully organised the Passenger Vehicle Expo 2023 & 2025 and has held the Omnicon event for the past three years, each time on a grand scale.', 'textarea');
set('About', 'organiser_web', 'Organiser website', 'https://www.aoboa.co.in', 'url');
set('About', 'organiser_logo', 'Organiser logo', L('img/assoc.png'), 'image');
set('About', 'team_text', 'Dedicated team', 'Our dedicated team comprises specialists with strong professional skills, motivation to achieve the goal, transparent communication, and a clear understanding of their roles and duties.', 'textarea');

set('Exhibit', 'shell_inr', 'Shell booth – Indian (per sqm)', 'INR 12,600 + 18% GST');
set('Exhibit', 'shell_min', 'Shell booth – minimum area', 'Min. area 9 sqm');
set('Exhibit', 'raw_inr', 'Raw space – Indian (per sqm)', 'INR 11,600 + 18% GST');
set('Exhibit', 'raw_min', 'Raw space – minimum area', 'Min. area 18 sqm');
set('Exhibit', 'shell_usd', 'Shell booth – International (per sqm)', 'USD 250 + 18% GST');
set('Exhibit', 'raw_usd', 'Raw space – International (per sqm)', 'USD 200 + 18% GST');
set('Exhibit', 'shell_deliverables', 'Shell booth deliverables', 'Modular stand\n1 information counter\n2 chairs\n3 spot lights\nCarpet\n1 power socket\nFascia with company name and booth number\nWaste bin', 'textarea');
set('Exhibit', 'power_charge', 'Power charge note', 'Raw space exhibitors only: per kW, per 9 sqm of raw space — INR 3,000 + 18% GST.', 'textarea');
set('Exhibit', 'floor_plan_image', 'Floor plan image', '/seed/floor-plan-2027.jpg', 'image');
set('Exhibit', 'marketing_intro', 'Marketing campaign intro', 'Benefit from an extensive marketing campaign that reaches passenger vehicle owners and industry professionals, ensuring maximum exposure for your brand.', 'textarea');

set('Contact', 'company_name', 'Company', 'MOBIZ Expo Pvt. Ltd.');
set('Contact', 'company_tag', 'Company tagline', 'Automotive Industry Consultant & Events');
set('Contact', 'address', 'Address', 'No. 1, Loganathan 3rd St, J N Salai, Next to Arumbakkam Metro Station, Chennai – 600094', 'textarea');
set('Contact', 'contact1_name', 'Contact 1 name', 'A. Anbalagan');
set('Contact', 'contact1_phone', 'Contact 1 phone', '+91 81480 45678');
set('Contact', 'contact2_name', 'Contact 2 name', '');
set('Contact', 'contact2_phone', 'Contact 2 phone', '');
set('Contact', 'email', 'Email', 'passengervehicleexpo@gmail.com');
set('Contact', 'email_alt', 'Alternate email', 'info@passengervehicleexpo.com');
set('Contact', 'map_embed', 'Google Maps embed URL', 'https://www.google.com/maps?q=Chennai+Trade+Centre,+Nandambakkam&output=embed', 'url');
set('Contact', 'facebook', 'Facebook', 'https://www.facebook.com/profile.php?id=61575052816768', 'url');
set('Contact', 'x', 'X / Twitter', 'https://x.com/PvtExpo44425', 'url');
set('Contact', 'instagram', 'Instagram', 'https://www.instagram.com/passengervehicleexpo2025', 'url');
set('Contact', 'linkedin', 'LinkedIn', 'https://www.linkedin.com/in/passenger-vehicle-expo-781518324', 'url');
set('Contact', 'youtube', 'YouTube', '', 'url');

set('Registration', 'visitor_reg_open', 'Visitor registration open', 'true', 'bool');
set('Registration', 'exhibitor_reg_open', 'Exhibitor registration open', 'true', 'bool');
set('Registration', 'award_reg_open', 'Award registration open', 'true', 'bool');
set('Registration', 'visitor_reg_note', 'Visitor registration note', 'Entry is free for trade visitors. Register once and show your e-pass (QR code) at the entrance.', 'textarea');
set('Registration', 'award_reg_note', 'Award registration note', 'Nominate your fleet or company for the Passenger Vehicle Expo 2027 Awards. Our team will contact shortlisted nominees.', 'textarea');

set('SEO', 'meta_description', 'Meta description', 'Passenger Vehicle Expo 3.0 — July 22, 23 & 24, 2027 at Chennai Trade Centre. The largest bus, van and car operator expo in South India, organised by AOBOA.', 'textarea');

// ---------------------------------------------------------------- items
const I = [];
const item = (collection, list) => list.forEach((x, i) => I.push({ collection, sort: i, title: '', subtitle: '', body: '', image_url: '', link: '', ...x }));

item('stats', [
  { title: '1,00,000+', body: 'Passenger vehicle owners reached' },
  { title: '9,000+', body: 'Vehicle operators at Expo 2025' },
  { title: '125', body: 'Exhibition stalls' },
  { title: '12', body: 'Conferences' },
  { title: '6', body: 'Award functions' },
  { title: '3', body: 'Days of business & networking' },
]);
item('visitor_profile', [
  { title: '60,000', body: 'Cab Owners' },
  { title: '49,000', body: 'Maxi Cab Van Owners' },
  { title: '12,000', body: 'School Bus Owners' },
  { title: '10,000', body: 'College Bus Owners' },
  { title: '10,000', body: 'Private Service Vehicle Owners (Buses & Minibus)' },
  { title: '6,000', body: 'Omni Bus Owners' },
  { title: '4,800', body: 'Mofussil Private Bus Owners' },
  { title: '4,500', body: 'Mofussil Private Minibus Owners' },
  { title: '4,000', body: 'Tourist Bus Owners' },
]);
item('sectors', [
  { title: 'Buses & Coaches', subtitle: 'bus', body: 'City buses\nInter-city buses\nLuxury coaches\nElectric, hybrid, CNG & LNG buses\nDouble-decker, sightseeing & shuttle buses\nVehicle tracking and telematics\nBus interiors and accessories\nAudio / video entertainment & infotainment\nWi-Fi and connectivity solutions' },
  { title: 'Vans & Mini Buses', subtitle: 'van', body: 'Luxury coaches\nPassenger vans\nMinibuses\nTourist vans\nSchool vans\nCollege vans\nEmployee transportation vans' },
  { title: 'Alternative Fuel Technologies', subtitle: 'bolt', body: 'Electric vehicle charging infrastructure\nBattery systems and technology\nNatural gas conversion kits\nBiofuel solutions and equipment\nEnergy management and optimisation systems' },
  { title: 'Insurance & Financing', subtitle: 'shield', body: 'Vehicle insurance providers\nLeasing and financing companies\nFinancial planning and consulting services\nInsurance brokerage services' },
  { title: 'Training & Education', subtitle: 'cap', body: 'Driver training programs\nTechnical training and certification courses\nIndustry publications and educational resources\nProfessional associations and organisations' },
]);
item('benefits', [
  { title: 'Latest Manufacturing Technologies' }, { title: 'New Business Opportunities' },
  { title: 'Quality Suppliers' }, { title: 'Gain Knowledge about Trends' },
  { title: 'Community Meet-ups' }, { title: 'Interactive Sessions' },
  { title: 'Meet Manufacturers, Dealers & Importers' }, { title: 'Ideal Networking Platform' },
]);
item('marketing', [
  'SMS campaigns', 'Personalised meetings with top industry users', 'Authentic industry database', 'VIP programmes for visitors',
  'Inviting members of trade associations', 'Email invitations', 'Personal invitations', 'Association heads',
  'Tele-marketing', 'Promotion via media partners', 'Show listing on top industry portals', 'Web banner advertisements on industry portals',
  'Newspaper advertisements', 'Magazine advertisements', 'Social networks & FM radio',
].map((t) => ({ title: t })));
item('press', [
  { title: 'IIT Madras', image_url: L('img/press/iit-medras.jpg') },
  { title: 'CUMTA', image_url: L('img/press/cumta.jpg') },
  { title: 'Sun News', image_url: L('img/press/sun-news.jpeg') },
  { title: 'Motor Vikatan – Page 1', image_url: L('img/press/motor-vikatan-page1.jpeg') },
  { title: 'Motor Vikatan – Page 2', image_url: L('img/press/motor-vikatan-page2.jpeg') },
  { title: 'ASRTU Letter', image_url: L('img/ASRTU.jpg') },
  { title: 'CUMTA Letter', image_url: L('img/Cumta_Letter.jpg') },
]);
item('partners', [
  { title: 'All Omni Bus Owners Association (AOBOA)', subtitle: 'Organised by', image_url: L('img/assoc.png'), link: 'https://www.aoboa.co.in' },
]);
item('award_categories', ['Omnibus', 'Tourist Bus', 'Private Company Operator', 'School Bus', 'College Bus', 'Minibus', 'Mofussil Bus', 'Government Bus', 'Van Operator', 'Car Operator'].map((t) => ({ title: t })));
item('visitor_categories', ['Omni Bus Owner', 'Mofussil Private Bus Owner', 'Mofussil Private Minibus Owner', 'Private Service Vehicle Owner', 'School Bus Owner', 'College Bus Owner', 'Tourist Bus Owner', 'Maxi Cab / Van Owner', 'Cab Owner', 'Fleet / Transport Manager', 'Manufacturer / Supplier', 'Government / Association', 'Other'].map((t) => ({ title: t })));

// ---------------------------------------------------------------- albums (from the original site's folders)
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const listDir = (rel) => {
  const dir = path.join(LEGACY, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort(natural).map((f) => L(`${rel}/${f}`));
};
const ALBUMS = [
  { slug: 'expo-2025-day-1-inauguration', title: 'Day 1 — Inauguration by Hon’ble S. Sivasankar', grp: 'Passenger Vehicle Expo 2025', dir: 'img/expo25/day1/morning' },
  { slug: 'expo-2025-day-1-electric-bus-launch', title: 'Day 1 — Next-Gen Electric Bus launch by Hon’ble T.R.B. Rajaa', grp: 'Passenger Vehicle Expo 2025', dir: 'img/expo25/day1/evening' },
  { slug: 'expo-2025-day-1-setup', title: 'Day 1 — Before the show', grp: 'Passenger Vehicle Expo 2025', dir: 'img/expo25/day1/before' },
  { slug: 'expo-2025-day-2', title: 'Day 2', grp: 'Passenger Vehicle Expo 2025', dir: 'img/expo25/day2' },
  { slug: 'expo-2025-day-3', title: 'Day 3', grp: 'Passenger Vehicle Expo 2025', dir: 'img/expo25/day3' },
  { slug: 'expo-2023', title: 'Passenger Vehicle Expo 2023', grp: 'Passenger Vehicle Expo 2023', dir: 'img/expo23' },
  { slug: 'omnicon-3-event', title: 'Omnicon 3 — Event', grp: 'Omnicon 3', dir: 'img/event' },
  { slug: 'omnicon-3-sponsors', title: 'Omnicon 3 — Sponsors', grp: 'Omnicon 3', dir: 'img/sponsors' },
  { slug: 'omnicon-3-awards', title: 'Omnicon 3 — Awards', grp: 'Omnicon 3', dir: 'img/award' },
];

// ---------------------------------------------------------------- documents
const DOCS = [
  { title: 'Passenger Vehicle Expo 2027 – Brochure', category: 'Brochure', url: '/seed/pv-expo-brochure-2027-small.pdf' },
  { title: 'Passenger Vehicle Expo 2027 – Brochure (High Quality)', category: 'Brochure', url: '/seed/pv-expo-brochure-2027.pdf' },
  { title: 'Floor Plan 2027 – Hall 1', category: 'Floor Plan', url: '/seed/floor-plan-2027.jpg' },
  { title: 'Exhibitor Directory 2025', category: 'Exhibitor Directory', url: L('passenger_vehicle_expo_2025.pdf') },
  { title: 'Exhibitor Directory 2023', category: 'Exhibitor Directory', url: L('passenger_vehicle_expo_2023.pdf') },
  { title: 'Brochure 2025', category: 'Previous Editions', url: L('expo-2025.pdf') },
  { title: 'Brochure 2023', category: 'Previous Editions', url: L('vechicle_expo_2023.pdf') },
];

// ---------------------------------------------------------------- stalls (from the 2027 floor plan, 95 stalls)
const STALL_SIZES = {};
const sz = (size, nums) => nums.forEach((n) => (STALL_SIZES[n] = size));
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
sz('8x3', [1, 3]);
sz('7x3', [2, 4, 5]);
sz('6x3', [6, 7, 8, 50, 53, 54, 57, 58, 61, 62, 65, 92, 95]);
sz('5x3', [9, 10, 11, 12, 14]);
sz('4x3', [13, 79, 80, 81, 82]);
sz('3x3', [...range(15, 41), ...range(42, 47), 93, 94]);
sz('6x9', [48, 49]);
sz('6x15', [51, 52, 55, 56, 59, 60, 63, 64]);
sz('6x4', [66, 69, 71, 72, 75, 76, 85, 86, 89, 90]);
sz('6x14', [67, 68]);
sz('6x5', [70, 73, 74, 77, 78, 83, 84, 87, 88, 91]);

async function main() {
  const reset = process.argv.includes('--reset-content');
  console.log('Applying schema…');
  await q(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

  // seed files that ship with the project (brochures + floor plan from the client)
  const seedDir = path.join(ROOT, 'public', 'seed');
  fs.mkdirSync(seedDir, { recursive: true });
  const copies = [
    ['PV Expo Browcher 2027 Small.pdf', 'pv-expo-brochure-2027-small.pdf'],
    ['PV Expo Browcher 2027.pdf', 'pv-expo-brochure-2027.pdf'],
    ['PV EXPO_2027 - Floor Plan.jpg.jpeg', 'floor-plan-2027.jpg'],
  ];
  for (const [src, dst] of copies) {
    const s = path.join(ROOT, src);
    if (fs.existsSync(s) && !fs.existsSync(path.join(seedDir, dst))) fs.copyFileSync(s, path.join(seedDir, dst));
  }

  if (reset) {
    console.log('Resetting content tables…');
    await q('TRUNCATE items, images, albums, documents, stalls RESTART IDENTITY CASCADE');
    await q('DELETE FROM settings');
  }

  console.log(`Settings: ${S.length}`);
  for (const s of S) {
    await q(
      `INSERT INTO settings (key, value, label, grp, type, sort) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, grp=EXCLUDED.grp, type=EXCLUDED.type, sort=EXCLUDED.sort`,
      [s.key, s.value, s.label, s.grp, s.type, s.sort]
    );
  }

  if (!(await one('SELECT 1 FROM items LIMIT 1'))) {
    console.log(`Items: ${I.length}`);
    for (const x of I) {
      await q('INSERT INTO items (collection,title,subtitle,body,image_url,link,sort) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [x.collection, x.title, x.subtitle, x.body, x.image_url, x.link, x.sort]);
    }
  }

  if (!(await one('SELECT 1 FROM albums LIMIT 1'))) {
    for (const [i, a] of ALBUMS.entries()) {
      const files = listDir(a.dir);
      const { id } = await one('INSERT INTO albums (slug,title,grp,sort) VALUES ($1,$2,$3,$4) RETURNING id', [a.slug, a.title, a.grp, i]);
      if (files.length) {
        const values = files.map((_, k) => `($1,$${k * 2 + 2},$${k * 2 + 3})`).join(',');
        await q(`INSERT INTO images (album_id,url,sort) VALUES ${values}`, [id, ...files.flatMap((f, k) => [f, k])]);
      }
      console.log(`Album ${a.slug}: ${files.length} images`);
    }
  }

  if (!(await one('SELECT 1 FROM documents LIMIT 1'))) {
    for (const [i, d] of DOCS.entries()) {
      await q('INSERT INTO documents (title,category,url,sort) VALUES ($1,$2,$3,$4)', [d.title, d.category, d.url, i]);
    }
    console.log(`Documents: ${DOCS.length}`);
  }

  if (!(await one('SELECT 1 FROM stalls LIMIT 1'))) {
    for (let n = 1; n <= 95; n++) {
      const size = STALL_SIZES[n];
      const [w, h] = size.split('x').map(Number);
      await q('INSERT INTO stalls (code,num,size,area_sqm) VALUES ($1,$2,$3,$4)', [`A${n}`, n, size, w * h]);
    }
    console.log('Stalls: 95');
  }

  const admins = await one('SELECT count(*)::int AS n FROM admin_users');
  if (!admins.n) {
    const email = process.env.ADMIN_EMAIL || 'admin@passengervehicleexpo.com';
    const pass = process.env.ADMIN_PASSWORD;
    if (!pass) throw new Error('Set ADMIN_PASSWORD in .env to create the first admin');
    await q('INSERT INTO admin_users (email,name,password_hash) VALUES ($1,$2,$3)', [email.toLowerCase(), 'Administrator', await bcrypt.hash(pass, 12)]);
    console.log(`Admin created: ${email}`);
  }
  console.log('Done.');
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => pool.end());
