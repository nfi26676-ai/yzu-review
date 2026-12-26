const paths = {
  user:'M20 21a8 8 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  lock:'M5 10h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1M7 10V7a5 5 0 1 1 10 0v3M12 14v3',
  eye:'M2 12Q12 -4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide:'M3 3l18 18M9 5q8-2 13 7l-3 4M5 7l-3 5q5 9 14 6',
  close:'M6 6l12 12M18 6L6 18',
  go:'M4 12h16m-7-7 7 7-7 7',
  next:'M9 5l7 7-7 7',back:'M15 5l-7 7 7 7',down:'M5 9l7 7 7-7',
  up:'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  mobile:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2',
  home:'M3 10l9-8 9 8v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1z',
  book:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  shield:'M12 2q4 3 9 4v5q0 7-9 11-9-4-9-11V6q5-1 9-4ZM8 12l3 3 5-6',
  pen:'M3 21l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L4 16zM14 6l4 4M3 21h17',
  lang:'M2 5h12M8 2v3m3 0Q10 14 2 17M5 9q2 4 6 6m1 6 5-12 5 12m-8-4h6',
  wrong:'M6 3h14v18H6a2 2 0 0 1-2-2V5q0-2 2-2M4 19q0-2 2-2h14M9 7l6 6m0-6-6 6',
  star:'M12 2l3.1 6.4 7 .9-5.1 5 1.2 7L12 18l-6.2 3.3 1.2-7-5.1-5 7-.9z',
  check:'M4 12l5 5L20 6', info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.5',
  logout:'M10 3H4v18h6m-1-9h13m-5-5 5 5-5 5',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  swap:'M4 8h16m-4-4 4 4-4 4m4 4H4m4 4-4-4 4-4',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',
  cards:'M7 8h15v12H7zM3 16H2V3h15v1M11 12h7M11 16h4'
};
function icon(name, size=20, filled=false) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(filled?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
}
