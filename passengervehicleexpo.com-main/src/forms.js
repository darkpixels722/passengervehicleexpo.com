/* Form definitions used to render public forms, validate submissions and display them in the admin. */
const SOURCES = ['Email', 'WhatsApp', 'Facebook / Instagram', 'Newspaper', 'Tele-calling', 'Outdoor advertising', 'Website / Google', 'Association', 'Friend / Colleague', 'Other'];
const SECTORS = ['Buses & Coaches', 'Vans & Mini Buses', 'Alternative Fuel Technologies', 'Insurance & Financing', 'Training & Education', 'Others'];
const FLEET = ['1 – 5', '6 – 20', '21 – 50', '51 – 100', '100+', 'Not an operator'];

const FORMS = {
  visitor: {
    label: 'Visitor Registration',
    prefix: 'V',
    fields: [
      { name: 'name', label: 'Full name', type: 'text', required: true, half: true },
      { name: 'mobile', label: 'Mobile number', type: 'tel', required: true, half: true },
      { name: 'email', label: 'Email', type: 'email', half: true },
      { name: 'company', label: 'Company / Travels name', type: 'text', half: true },
      { name: 'designation', label: 'Designation', type: 'text', half: true },
      { name: 'category', label: 'I am a', type: 'select', required: true, options: 'items:visitor_categories', half: true },
      { name: 'fleet_size', label: 'Fleet size', type: 'select', options: FLEET, half: true },
      { name: 'city', label: 'City', type: 'text', required: true, half: true },
      { name: 'state', label: 'State', type: 'text', half: true, value: 'Tamil Nadu' },
      { name: 'days', label: 'Days you plan to visit', type: 'checkboxes', options: ['Day 1 – July 22', 'Day 2 – July 23', 'Day 3 – July 24'] },
      { name: 'interests', label: 'Interested in', type: 'checkboxes', options: SECTORS },
      { name: 'source', label: 'How did you hear about us?', type: 'select', options: SOURCES },
    ],
  },
  exhibitor: {
    label: 'Exhibitor Registration',
    prefix: 'E',
    fields: [
      { name: 'company', label: 'Company name', type: 'text', required: true, half: true },
      { name: 'website', label: 'Company website', type: 'url', half: true, placeholder: 'https://' },
      { name: 'name', label: 'Contact person', type: 'text', required: true, half: true },
      { name: 'designation', label: 'Designation', type: 'text', half: true },
      { name: 'mobile', label: 'Mobile number', type: 'tel', required: true, half: true },
      { name: 'email', label: 'Email', type: 'email', required: true, half: true },
      { name: 'country', label: 'Country', type: 'text', required: true, half: true, value: 'India' },
      { name: 'state', label: 'State', type: 'text', half: true },
      { name: 'city', label: 'City', type: 'text', half: true },
      { name: 'product_category', label: 'Product category', type: 'select', required: true, options: SECTORS, half: true },
      { name: 'business_type', label: 'Business type', type: 'select', required: true, options: ['Manufacturer', 'Import / Export', 'Exporter', 'Distributor', 'Trader', 'Service Provider', 'Others'], half: true },
      { name: 'space_type', label: 'Space required', type: 'select', options: ['Shell booth', 'Raw space', 'Not sure yet'], half: true },
      { name: 'stall_size', label: 'Preferred stall size', type: 'select', options: ['3x3 (9 sqm)', '4x3 (12 sqm)', '5x3 (15 sqm)', '6x3 (18 sqm)', '6x4 (24 sqm)', '6x5 (30 sqm)', '7x3 (21 sqm)', '8x3 (24 sqm)', '6x9 (54 sqm)', '6x14 (84 sqm)', '6x15 (90 sqm)', 'Custom'], half: true },
      { name: 'stall_pref', label: 'Preferred stall number(s)', type: 'text', half: true, placeholder: 'e.g. A51, A52' },
      { name: 'products', label: 'Products / services you deal in', type: 'textarea' },
      { name: 'source', label: 'How did you hear about us?', type: 'select', options: SOURCES },
    ],
  },
  award: {
    label: 'Award Registration',
    prefix: 'A',
    fields: [
      { name: 'name', label: 'Full name', type: 'text', required: true, half: true },
      { name: 'mobile', label: 'Mobile number', type: 'tel', required: true, half: true },
      { name: 'email', label: 'Email', type: 'email', required: true, half: true },
      { name: 'company', label: 'Company / Travels name', type: 'text', required: true, half: true },
      { name: 'designation', label: 'Designation', type: 'text', half: true },
      { name: 'category', label: 'Award category', type: 'select', required: true, options: 'items:award_categories', half: true },
      { name: 'fleet_size', label: 'Fleet size', type: 'select', options: FLEET, half: true },
      { name: 'city', label: 'City', type: 'text', half: true },
      { name: 'achievements', label: 'Why should you win? (achievements, service record, quality)', type: 'textarea' },
    ],
  },
  contact: {
    label: 'Contact Message',
    prefix: 'C',
    fields: [
      { name: 'name', label: 'Your name', type: 'text', required: true, half: true },
      { name: 'email', label: 'Email', type: 'email', required: true, half: true },
      { name: 'mobile', label: 'Mobile', type: 'tel', half: true },
      { name: 'subject', label: 'Subject', type: 'select', options: ['Exhibiting / stall booking', 'Visiting', 'Sponsorship', 'Awards', 'Media', 'Other'], half: true },
      { name: 'message', label: 'Message', type: 'textarea', required: true },
    ],
  },
  stall: {
    label: 'Stall Enquiry',
    prefix: 'S',
    fields: [
      { name: 'stall', label: 'Stall', type: 'text', required: true, half: true },
      { name: 'company', label: 'Company name', type: 'text', required: true, half: true },
      { name: 'name', label: 'Contact person', type: 'text', required: true, half: true },
      { name: 'mobile', label: 'Mobile', type: 'tel', required: true, half: true },
      { name: 'email', label: 'Email', type: 'email', half: true },
      { name: 'message', label: 'Message', type: 'textarea' },
    ],
  },
};

const MAX = 2000;
const clean = (v) => String(v ?? '').trim().slice(0, MAX);

/** Resolve "items:collection" option lists. */
async function resolve(form, items) {
  const fields = [];
  for (const f of form.fields) {
    let options = f.options;
    if (typeof options === 'string' && options.startsWith('items:')) options = (await items(options.slice(6))).map((x) => x.title);
    fields.push({ ...f, options });
  }
  return { ...form, fields };
}

/** Validate a submission; returns { data, errors }. */
function validate(form, body) {
  const data = {};
  const errors = {};
  for (const f of form.fields) {
    let v = body[f.name];
    if (f.type === 'checkboxes') {
      v = [].concat(v || []).map(clean).filter((x) => !f.options || f.options.includes(x));
      data[f.name] = v;
      if (f.required && !v.length) errors[f.name] = 'Please choose at least one';
      continue;
    }
    v = clean(v);
    data[f.name] = v;
    if (f.required && !v) { errors[f.name] = 'Required'; continue; }
    if (!v) continue;
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.name] = 'Enter a valid email';
    if (f.type === 'tel' && v.replace(/\D/g, '').length < 10) errors[f.name] = 'Enter a valid phone number';
    if (f.type === 'select' && Array.isArray(f.options) && !f.options.includes(v)) errors[f.name] = 'Choose an option';
  }
  return { data, errors };
}

module.exports = { FORMS, resolve, validate };
