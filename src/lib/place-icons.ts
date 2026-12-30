import type { PlaceKind } from "./places";

/** Approved icon set, drawn on a 24 × 24 grid (stroke only). Static strings: never put user text here. */
export const PLACE_ICONS: Record<PlaceKind, string> = {
  cachoeira: "<path d='M2.500 5H7c1.700 0 2.500 1 2.500 2.500V16'/><path d='M21.500 5H17c-1.700 0-2.500 1-2.500 2.500V16'/><path d='M12 8v8'/><path d='M2.500 21c1.600-1.200 3.200-1.200 4.750 0s3.200 1.200 4.750 0 3.200-1.200 4.750 0 3.200 1.200 4.750 0'/>",
  praia: "<path d='M2 17.500c3.200-.6 4.400-3 5.300-6C8.600 7 11.500 4 15.500 4c3.700 0 6 2.400 6 5.200 0 2.200-1.500 3.600-3.300 3.600-1.600 0-2.700-1-2.700-2.400 0-1 .6-1.700 1.500-1.900'/><path d='M17 8.500c-3.600.2-5.200 3-4.500 5.500.5 1.900 2.200 3.200 4.500 3.500'/><path d='M2.500 21c1.600-1.200 3.200-1.200 4.750 0s3.200 1.200 4.750 0 3.200-1.200 4.750 0 3.200 1.200 4.750 0'/>",
  mina: "<path d='M12 2.500c2 2.400 3.200 4 3.200 5.700a3.200 3.200 0 0 1-6.400 0c0-1.700 1.200-3.300 3.200-5.700z'/><path d='M2.500 17.500l2.300-4 3.400-.8 2 2.800M21.500 17.500l-2.300-4-3.400-.8-2 2.800'/><path d='M2.500 21c1.600-1.200 3.200-1.200 4.750 0s3.200 1.200 4.750 0 3.200-1.200 4.750 0 3.200 1.200 4.750 0'/>",
  mata: "<path d='M8 17.500V10M8 13.500l2.200-2'/><path d='M5.700 15A3.700 3.700 0 0 1 4 8.300 4.200 4.200 0 0 1 12 7a3.800 3.800 0 0 1-.5 7.600c-1.800.5-3.900.6-5.800.4z'/><path d='M15 5.200a3.300 3.300 0 0 1 4.700 3.500 3.300 3.300 0 0 1-1.700 6.200h-2'/><path d='M8 17.500V21M17 11.500V21'/><path d='M3 21h18'/>",
  lago: "<path d='M12 5.500c5.500 0 9.700 2.900 9.700 6.700S17.500 19 12 19s-9.700-3-9.700-6.800S6.500 5.500 12 5.500z'/><path d='M6.500 11c1.400-1.100 2.700-1.100 4.100 0s2.700 1.100 4.100 0 2-1 2.800-.6'/><path d='M8.800 15c1.100-.9 2.200-.9 3.300 0s2.200.9 3.300 0'/>",
  rio: "<path d='M8 2.500C4 5 3.500 8 7 10.500s3.500 6-4.500 11'/><path d='M17 2.500c-4 2.500-4 4.500-.5 7 5 3.500 5.500 8 2 12'/><path d='M9.300 6.300c1-.8 2-.8 3 0'/><path d='M11 12c1-.8 2-.8 3 0s2 .8 3 0'/><path d='M9.300 17.500c1.200-.9 2.300-.9 3.500 0s2.300.9 3.500 0'/>",
  mangue: "<path d='M12 12V7.500M12 9.500l3-2.300'/><path d='M5.500 10A3.300 3.300 0 0 1 5 3.900C6.500 2.300 8.700 2 10.500 2.700c2-1 4.700-.9 6.300.6a3.500 3.500 0 0 1 2 6.700'/><path d='M12 12C8 12 4.700 14 4 18M12 12c4 0 7.300 2 8 6M12 12c-2 1-3.300 3-3.500 6M12 12c2 1 3.300 3 3.500 6'/><path d='M2.500 21c1.600-1.200 3.200-1.200 4.750 0s3.200 1.200 4.750 0 3.200-1.200 4.750 0 3.200 1.200 4.750 0'/>",
  cemiterio: "<path d='M5.500 21V10a6.500 6.500 0 0 1 13 0v11'/><path d='M3 21h18'/><path d='M12 7.500v9M9 10.500h6'/>",
  pedreira: "<path d='M2.500 20.500l2-7 4-2.500 4.500 3.500 1 6z'/><path d='M8 11l2-6 5-2 5 4 1.500 13.500H14'/><path d='M15 3l-1.500 6 3 3.500M8.500 11l-.5 5'/>",
};

/** Pin for the map, as an image Google Maps can load. */
export function pinUrl(kind: PlaceKind, color: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='34' height='42' viewBox='0 0 34 42'>`
    + `<path d='M17 40.500l-5.500-7.300a16 16 0 1 1 11 0z' fill='${color}' stroke='#fff' stroke-width='2' stroke-linejoin='round'/>`
    + `<g transform='translate(7 8) scale(.8333)' fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'>${PLACE_ICONS[kind]}</g></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/** Circle for several places together: their color when they are all of one kind, neutral when mixed. */
export function groupUrl(count: number, color = "#44403C"): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'>`
    + `<circle cx='20' cy='20' r='18.500' fill='${color}' fill-opacity='.3'/><circle cx='20' cy='20' r='15' fill='${color}' stroke='#fff' stroke-width='2'/>`
    + `<text x='20' y='24.700' text-anchor='middle' font-family='Inter,system-ui,sans-serif' font-size='13' font-weight='600' fill='#fff'>${count}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
