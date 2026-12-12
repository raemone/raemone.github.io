// Starter plan for a family moving back to France. Days are relative to move
// day (the flight, day 0). Everything is editable or deletable in the app.
import { addDays, uid } from './util.js';

// [key, phase, title, startDay, endDay, dependsOn[], description]
const TASKS = [
  // Paperwork
  ['passports', 'Paperwork', 'Check passports & ID cards for everyone', -150, -120, [], 'Every passport and carte d’identité should be valid well past the move. Renewals through the consulate can take 4–8 weeks.'],
  ['civil', 'Paperwork', 'Transcribe foreign civil records (births, marriage)', -150, -90, [], 'If a child was born or you married outside France, request the transcription from the consulate / Service central d’état civil (Nantes) so you have French records and a livret de famille. Delete if already done.'],
  ['spouse', 'Paperwork', 'Spouse residence rights (if not an EU citizen)', -150, -60, [], 'A non-EU spouse of a French citizen applies before leaving for a long-stay visa “conjoint de Français” (VLS-TS), then validates it online after arrival. Delete if not applicable.'],
  ['cert', 'Paperwork', 'Get the certificat de changement de résidence', -75, -45, [], 'Issued by the consulate. It lets you bring household goods into France duty-free; the movers and French customs will ask for it.'],
  ['inventory', 'Paperwork', 'Write the detailed inventory for customs', -60, -30, [], 'Dated and signed list of what you ship with estimated values, in two copies. It goes with the certificat de changement de résidence.'],
  ['radiation', 'Paperwork', 'Leave the consular register', 0, 14, ['moveday'], 'Radiation du registre des Français établis hors de France, online or through the consulate, once you have left.'],
  ['address', 'Paperwork', 'Send the new address everywhere', 0, 21, ['moveday'], 'Banks, insurers, employers, pension funds, subscriptions. Set up mail forwarding in the old country.'],
  ['vote', 'Paperwork', 'Register on the electoral roll in the new commune', 7, 60, ['radiation'], 'Online on service-public.fr once you have proof of address.'],

  // Moving & shipping
  ['sortout', 'Moving & shipping', 'Decide what to ship, sell, store or give away', -120, -95, [], 'Room by room. Big items decide the container size.'],
  ['quotes', 'Moving & shipping', 'Get 3 quotes from international movers', -120, -95, [], 'Ask for a home survey, container size (20 ft, 40 ft or groupage), door-to-door service including French customs clearance, and insurance.'],
  ['mover', 'Moving & shipping', 'Choose the mover and sign the contract', -94, -85, ['quotes', 'sortout'], 'Check the insurance value, the pack-out dates and what the movers will not take.'],
  ['flights', 'Moving & shipping', 'Book flights', -100, -85, [], 'Check baggage allowances and, if you travel with pets, whether they can fly in the cabin.'],
  ['sell', 'Moving & shipping', 'Sell or give away what is not coming', -84, -16, ['sortout'], ''],
  ['packout', 'Moving & shipping', 'Pack-out day (movers)', -14, -12, ['mover', 'cert', 'inventory'], 'Keep passports, documents, medication and the suitcases away from the movers.'],
  ['luggage', 'Moving & shipping', 'Pack suitcases for the first 6–10 weeks', -14, -2, [], 'A shipment by sea usually takes 4–10 weeks door to door.'],
  ['moveday', 'Moving & shipping', 'Move day: fly to France', 0, 0, ['flights'], ''],
  ['delivery', 'Moving & shipping', 'Shipment delivered in France', 45, 60, ['packout', 'housingfr'], 'Customs clearance happens before delivery: keep the certificat and inventory at hand.'],

  // Housing
  ['notice', 'Housing', 'Give notice to the landlord or list the house', -100, -90, [], 'Check the notice period in the lease.'],
  ['dossier', 'Housing', 'Prepare a French rental file (dossier de location)', -90, -60, [], 'IDs, employment contract or proof of income, last payslips, last tax notice, guarantor or Visale certificate.'],
  ['temphousing', 'Housing', 'Book temporary housing for the arrival', -60, -45, [], 'Furnished rental for 1–2 months while you visit places.'],
  ['housingfr', 'Housing', 'Find long-term housing in France', -60, 30, ['dossier'], ''],
  ['insurance', 'Housing', 'Home insurance (assurance habitation)', 20, 30, ['housingfr'], 'Required for tenants; the landlord asks for the certificate when you get the keys.'],
  ['utilities', 'Housing', 'Electricity, internet and water in the new home', 20, 35, ['housingfr'], ''],
  ['cancel', 'Housing', 'Cancel utilities and subscriptions abroad', -14, 0, [], ''],
  ['checkout', 'Housing', 'Final inspection and deposit back', -3, 30, ['notice'], ''],

  // Money
  ['bank', 'Money', 'Open or reactivate a French bank account', -90, -45, [], 'Needed for the rental, salary, CAF and the CPAM.'],
  ['transfer', 'Money', 'Plan the currency transfers (USD → EUR)', -60, 14, ['bank'], 'Compare transfer services; split large amounts.'],
  ['foreignaccts', 'Money', 'Keep one account abroad; update the address on the others', -30, 7, [], ''],
  ['taxes', 'Money', 'Taxes: last return abroad and first French declaration', 0, 180, ['moveday'], 'The first French income declaration is due the following spring. Foreign accounts are declared on form 3916.'],

  // Health
  ['records', 'Health', 'Collect medical records, prescriptions and vaccination records', -45, -14, [], ''],
  ['bridge', 'Health', 'Bridge health insurance for the first months', -30, -7, [], 'Covers the gap until the CPAM affiliation is active.'],
  ['cpam', 'Health', 'Register with the CPAM (Ameli) and get Carte Vitale', 3, 30, ['moveday'], 'If you work in France the affiliation is immediate; otherwise the Protection universelle maladie applies after 3 months of stable residence.'],
  ['mutuelle', 'Health', 'Choose a mutuelle (complementary health insurance)', 7, 30, ['cpam'], 'Often provided by the employer.'],
  ['doctor', 'Health', 'Declare a médecin traitant', 15, 60, ['cpam'], ''],

  // Family & school
  ['schoolout', 'Family & school', 'Get school records and the leaving certificate', -40, -10, [], 'Delete if not applicable.'],
  ['schoolin', 'Family & school', 'Enrol the kids: mairie, then school', -60, 10, [], 'Primary school: register at the mairie, then at the school. Collège/lycée: contact the DSDEN of the département. Check the mandatory vaccinations. Delete if not applicable.'],
  ['caf', 'Family & school', 'Open a CAF account (family allowances)', 14, 60, ['moveday'], ''],
  ['pets', 'Family & school', 'Pets: microchip, rabies vaccine, EU health certificate', -60, -3, [], 'Microchip before the rabies vaccine; vaccine at least 21 days before travel; official EU health certificate within 10 days of arrival. Book the pet on the flight early. Delete if not applicable.'],

  // Car & transport
  ['cardecision', 'Car & transport', 'Decide: sell the car or ship it', -120, -100, [], ''],
  ['carsell', 'Car & transport', 'Sell the car', -45, -3, ['cardecision'], 'Keep it as late as possible, or arrange a pick-up after you leave.'],
  ['license', 'Car & transport', 'Exchange driving licences', 14, 120, ['moveday'], 'Online via the ANTS. Whether a foreign licence can be exchanged depends on reciprocity with the issuing state or country; check early.'],
  ['frenchcar', 'Car & transport', 'Buy or lease a car in France and insure it', 7, 45, ['moveday'], ''],

  // Arrival
  ['sim', 'Arrival', 'French phone numbers (SIM or eSIM)', -7, 2, [], 'Many services send codes by SMS to a French number.'],
  ['francetravail', 'Arrival', 'If job-seeking: register with France Travail', 3, 14, ['moveday'], 'Delete if not applicable.'],
  ['mairie', 'Arrival', 'Check in with the mairie', 7, 30, ['housingfr'], 'School, waste collection, residents’ parking.'],
];

// [label, category, type, amount, currency]
const BUDGET = [
  ['International movers (door to door)', 'Moving', 'cost', 9000, 'USD'],
  ['Flights', 'Travel', 'cost', 3500, 'USD'],
  ['Extra baggage', 'Travel', 'cost', 400, 'USD'],
  ['Temporary housing (1 month)', 'Housing', 'cost', 2500, 'EUR'],
  ['Rental deposit and first month', 'Housing', 'cost', 3000, 'EUR'],
  ['Rental agency fees', 'Housing', 'cost', 1200, 'EUR'],
  ['Furniture and appliances', 'Setting up', 'cost', 4000, 'EUR'],
  ['Pet travel and vet certificates', 'Pets', 'cost', 900, 'USD'],
  ['Sale of the car', 'Car', 'income', 8000, 'USD'],
  ['Deposit refund (current home)', 'Housing', 'income', 2000, 'USD'],
  ['Sale of furniture', 'Moving', 'income', 1500, 'USD'],
];

export function buildSeed(moveDate, who = '') {
  const now = new Date().toISOString();
  const ids = Object.fromEntries(TASKS.map((t) => [t[0], uid()]));
  const tasks = TASKS.map(([key, phase, title, s, e, deps, description]) => ({
    id: ids[key],
    title,
    description,
    phase,
    start: addDays(moveDate, s),
    end: addDays(moveDate, e),
    status: 'todo',
    owner: '',
    depends_on: deps.map((d) => ids[d]).join(','),
    notes: '',
    updated_at: now,
    updated_by: who,
  }));
  const budget = BUDGET.map(([label, category, type, amount, currency]) => ({
    id: uid(),
    label,
    category,
    type,
    amount,
    currency,
    date: '',
    status: 'estimated',
    task_id: '',
    notes: 'Starter estimate: replace with your quote.',
    updated_at: now,
    updated_by: who,
  }));
  const events = [
    { id: uid(), title: 'Movers’ home survey', date: addDays(moveDate, -105), start_time: '10:00', end_time: '11:00', location: 'Home', description: 'The mover walks through the house to estimate volume.', task_id: ids.quotes, updated_at: now, updated_by: who },
  ];
  return { tasks, budget, events };
}
