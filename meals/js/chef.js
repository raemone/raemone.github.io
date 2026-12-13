// Chef Marcel, the app's mascot: an original cartoon French chef drawn in SVG.
//   chef({ wave: true })   bust, waving a wooden spoon (sign-in, empty states)
//   chef({ face: true })   head only (header, icon)
//   mood: 'happy' (eyes closed with joy) or 'wow' (eyes open)

const INK = '#3a2a20';

export function chef({ face = false, wave = false, mood = 'happy', label = 'Chef Marcel' } = {}) {
  const vb = face ? '34 -4 132 170' : wave ? '20 -4 190 240' : '30 -4 140 240';
  const eyes = mood === 'wow'
    ? `<ellipse cx="84" cy="104" rx="6" ry="7.5" fill="${INK}"/><ellipse cx="116" cy="104" rx="6" ry="7.5" fill="${INK}"/>
       <circle cx="86" cy="101" r="2.2" fill="#fff"/><circle cx="118" cy="101" r="2.2" fill="#fff"/>`
    : `<path d="M75 106q9-11 18 0M107 106q9-11 18 0" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`;
  const mouth = mood === 'wow'
    ? `<ellipse cx="100" cy="144" rx="9" ry="10" fill="#8e2a35" stroke="${INK}" stroke-width="3"/>`
    : `<path d="M82 137q18 24 36 0q-18 6-36 0z" fill="#8e2a35" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
       <path d="M92 146q8 6 16 0q-8-5-16 0z" fill="#ff7b7b"/>`;

  const body = face ? '' : `
    <path d="M44 236c0-46 22-70 56-70s56 24 56 70z" fill="#fff" stroke="${INK}" stroke-width="3.5"/>
    <path d="M100 168v68" stroke="#e7e1d8" stroke-width="3"/>
    <g fill="#d9d2c7" stroke="${INK}" stroke-width="2"><circle cx="86" cy="196" r="4"/><circle cx="114" cy="196" r="4"/><circle cx="86" cy="218" r="4"/><circle cx="114" cy="218" r="4"/></g>
    <g transform="translate(64 200)"><rect width="5" height="10" fill="#1f4bb8"/><rect x="5" width="5" height="10" fill="#fff"/><rect x="10" width="5" height="10" fill="#e1323f"/><rect width="15" height="10" fill="none" stroke="${INK}" stroke-width="1.5"/></g>
    <path d="M76 160h48l-24 28z" fill="#e1323f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="100" cy="163" r="8" fill="#e1323f" stroke="${INK}" stroke-width="3"/>`;

  const arm = !wave ? '' : `
    <g class="chef-arm">
      <path d="M190 46l-16 66" stroke="#b9772f" stroke-width="7" stroke-linecap="round"/>
      <ellipse cx="192" cy="36" rx="10" ry="15" transform="rotate(14 192 36)" fill="#d99a4e" stroke="${INK}" stroke-width="3"/>
      <path d="M146 192c10-24 18-48 26-70" fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round"/>
      <path d="M146 192c10-24 18-48 26-70" fill="none" stroke="#fff" stroke-width="19.5" stroke-linecap="round"/>
      <circle cx="174" cy="114" r="13" fill="#ffd2ad" stroke="${INK}" stroke-width="3"/>
    </g>`;

  return `<svg class="chef" viewBox="${vb}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">
    ${body}
    <circle cx="50" cy="116" r="11" fill="#ffc9a3" stroke="${INK}" stroke-width="3"/>
    <circle cx="150" cy="116" r="11" fill="#ffc9a3" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="100" cy="114" rx="50" ry="47" fill="#ffd9b8" stroke="${INK}" stroke-width="3.5"/>
    <g fill="#fff" stroke="${INK}" stroke-width="3.5">
      <circle cx="66" cy="44" r="24"/><circle cx="134" cy="44" r="24"/><circle cx="100" cy="30" r="30"/>
      <rect x="60" y="50" width="80" height="30" rx="8"/>
    </g>
    <path d="M66 44a24 24 0 0 1 10-19M100 30a30 30 0 0 1 14-25" fill="none" stroke="#fff" stroke-width="6"/>
    <path d="M62 58h76M62 72h76" stroke="#ece6dc" stroke-width="3"/>
    <path d="M74 92q9-6 18-2M108 90q9-4 18 2" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    ${eyes}
    <ellipse cx="70" cy="126" rx="10" ry="6.5" fill="#ff8f86" opacity=".55"/>
    <ellipse cx="130" cy="126" rx="10" ry="6.5" fill="#ff8f86" opacity=".55"/>
    ${mouth}
    <path d="M100 130c-8-9-22-9-30-1-5 5-3 12 3 11 2-4 6-6 10-5 6 1 11 0 17-5zM100 130c8-9 22-9 30-1 5 5 3 12-3 11-2-4-6-6-10-5-6 1-11 0-17-5z" fill="#4a2c1c" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <ellipse cx="100" cy="119" rx="10" ry="8" fill="#ffbd98" stroke="${INK}" stroke-width="3"/>
    ${arm}
  </svg>`;
}

// The chef with a speech bubble.
export const chefSays = (html, opts = {}) =>
  `<div class="chef-says ${opts.big ? 'big' : ''}">${chef(opts)}<div class="bubble">${html}</div></div>`;
