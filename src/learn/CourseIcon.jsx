const ICON_PATHS = {
  market: "M3 3v17h18M8 16v-4m5 4V8m5 8V5",
  company: "M3 21h18M6 21V7l9-4v18m0-11h4v11M9 9h2m-2 4h2m-2 4h2",
  account: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  funding: "M20 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-3m-18-7V7a2 2 0 0 1 2-2h13m3 6h-5a2.5 2.5 0 1 0 0 5h5Zm-5 2.5h.01",
  order: "M4 8h15m-4-4 4 4-4 4m5 4H5m4 4-4-4 4-4",
  review: "M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 5a3 3 0 0 1 6 0v2H9Zm0 9 2 2 4-4",
  stock: "M5 5h14v14H5zm3 4h8m-8 4h5m-5 3h4",
  fund: "M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  practice: "m4 16-1 5 5-1 12-12-4-4L4 16Zm10-10 4 4",
  check: "m5 12 4 4L19 6",
};

export default function CourseIcon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICON_PATHS[name]} />
  </svg>;
}

