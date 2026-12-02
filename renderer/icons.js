// Line icons (16x16, stroked by CSS). Shared by the panel (app.js) and the tour, so its pictures match the app.
// Constant markup only: the renderers put these in with innerHTML.
(function (root) {
  const ICONS = {
    jump: '<svg viewBox="0 0 16 16"><path d="M6 3.5h6.5V10M12.5 3.5 4 12" /></svg>',
    close: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" /></svg>',
    sound: '<svg viewBox="0 0 16 16"><path d="M3 6.5h2.5L9 4v8L5.5 9.5H3z" /><path d="M11 6.2a2.6 2.6 0 0 1 0 3.6" /></svg>',
    mute: '<svg viewBox="0 0 16 16"><path d="M3 6.5h2.5L9 4v8L5.5 9.5H3z" /><path d="M11 6.5l3 3M14 6.5l-3 3" /></svg>',
    up: '<svg viewBox="0 0 16 16"><path d="M4 10l4-4 4 4" /></svg>',
    down: '<svg viewBox="0 0 16 16"><path d="M4 6l4 4 4-4" /></svg>',
    chev: '<svg viewBox="0 0 16 16"><path d="M4.5 6l3.5 3.5L11.5 6" /></svg>',
    pin: '<svg viewBox="0 0 16 16"><path d="M6 2.5h4M7 2.5v4L5 9.5h6L9 6.5v-4M8 9.5V14" /></svg>',
    more: '<svg viewBox="0 0 16 16"><path d="M4 8h.01M8 8h.01M12 8h.01" stroke-width="2.6" /></svg>',
    bell: '<svg viewBox="0 0 16 16"><path d="M4 11V7.5a4 4 0 0 1 8 0V11l1 1.5H3zM6.5 14h3" /></svg>',
    bellOff: '<svg viewBox="0 0 16 16"><path d="M4 11V7.5a4 4 0 0 1 6.2-3.3M12 7.5V11l1 1.5H5M6.5 14h3M2.5 2.5l11 11" /></svg>',
    list: '<svg viewBox="0 0 16 16"><path d="M3 4.5h10M3 8h10M3 11.5h6" /></svg>',
    gear: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.2" /><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4" /></svg>',
    dock: '<svg viewBox="0 0 16 16"><rect x="2.5" y="9.5" width="11" height="4" rx="1.5" /><path d="M5 7h.01M8 7h.01M11 7h.01" stroke-width="2.4" /></svg>',
    expand: '<svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="2" /><path d="M2.5 6h11" /></svg>',
    minimise: '<svg viewBox="0 0 16 16"><path d="M4 11.5h8" /></svg>',
    sidebar: '<svg viewBox="0 0 16 16"><rect x="2.5" y="3" width="11" height="10" rx="2" /><path d="M6.5 3v10" /></svg>',
    grip: '<svg viewBox="0 0 16 16"><path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" stroke-width="2.4" /></svg>',
    refresh: '<svg viewBox="0 0 16 16"><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.8v2.9h-2.9" /></svg>',
    // board icons (src/boards.js ICONS)
    star: '<svg viewBox="0 0 16 16"><path d="M8 2.5l1.7 3.5 3.8.5-2.8 2.6.7 3.8L8 11.1l-3.4 1.8.7-3.8-2.8-2.6 3.8-.5z" /></svg>',
    heart: '<svg viewBox="0 0 16 16"><path d="M8 13.2C3.5 10.4 2.4 7.6 3.6 5.4c1.1-2 3.4-2 4.4-.3 1-1.7 3.3-1.7 4.4.3 1.2 2.2.1 5-4.4 7.8z" /></svg>',
    bolt: '<svg viewBox="0 0 16 16"><path d="M9 2.5 4 9h4l-1 4.5L12 7H8z" /></svg>',
    flask: '<svg viewBox="0 0 16 16"><path d="M6.5 2.5h3M7 2.5v4L3.5 12a1 1 0 0 0 .9 1.5h7.2a1 1 0 0 0 .9-1.5L9 6.5v-4M5 10h6" /></svg>',
    book: '<svg viewBox="0 0 16 16"><path d="M3 3.5h4a1 1 0 0 1 1 1v9a1.5 1.5 0 0 0-1.5-1.5H3zM13 3.5H9a1 1 0 0 0-1 1v9a1.5 1.5 0 0 1 1.5-1.5H13z" /></svg>',
    code: '<svg viewBox="0 0 16 16"><path d="M5.5 5 2.5 8l3 3M10.5 5l3 3-3 3M9 3.5l-2 9" /></svg>',
    music: '<svg viewBox="0 0 16 16"><path d="M6 12V4l7-1.5v8M6 12a1.8 1.5 0 1 1-1.8-1.5A1.8 1.5 0 0 1 6 12zM13 10.5a1.8 1.5 0 1 1-1.8-1.5 1.8 1.5 0 0 1 1.8 1.5z" /></svg>',
    leaf: '<svg viewBox="0 0 16 16"><path d="M3.5 12.5C3.5 6.5 7 3.5 13 3.5c0 6-3 9.5-9 9.5zM3.5 12.5 9 7" /></svg>',
    rocket: '<svg viewBox="0 0 16 16"><path d="M9.5 6.5a1 1 0 1 0 0-.01M5 11c-1.5.5-2 2-2 2s1.5-.5 2-2zM6 10l-1.5-1.5L6 6.5c2-3 4.5-4 7.5-4 0 3-1 5.5-4 7.5L7.5 11.5z" /></svg>',
    coffee: '<svg viewBox="0 0 16 16"><path d="M3 6.5h8v3.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM11 7.5h1a1.5 1.5 0 0 1 0 3h-1M5.5 2.5v2M8.5 2.5v2" /></svg>',
    flag: '<svg viewBox="0 0 16 16"><path d="M4 13.5v-11M4 3h7.5l-1.5 2.5L11.5 8H4" /></svg>',
    box: '<svg viewBox="0 0 16 16"><path d="M2.5 5 8 2.5 13.5 5v6L8 13.5 2.5 11zM2.5 5 8 7.5 13.5 5M8 7.5v6" /></svg>',
    globe: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" /><path d="M2.5 8h11M8 2.5c-2.2 2.8-2.2 8.2 0 11M8 2.5c2.2 2.8 2.2 8.2 0 11" /></svg>',
    cap: '<svg viewBox="0 0 16 16"><path d="M1.5 6.5 8 3.5l6.5 3L8 9.5zM4.5 8v3c2 1.5 5 1.5 7 0V8M14.5 6.5v3.5" /></svg>',
    // sidebar
    eye: '<svg viewBox="0 0 16 16"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></svg>',
    eyeOff: '<svg viewBox="0 0 16 16"><path d="M6.2 4c.6-.3 1.2-.5 1.8-.5 4 0 6.5 4.5 6.5 4.5s-.7 1.3-2 2.6M4.3 5.1C2.6 6.3 1.5 8 1.5 8S4 12.5 8 12.5c1.2 0 2.3-.4 3.2-1M2.5 2.5l11 11" /></svg>',
    pencil: '<svg viewBox="0 0 16 16"><path d="M10.5 3.5l2 2L6 12l-2.5.5L4 10z" /></svg>',
    home: '<svg viewBox="0 0 16 16"><path d="M2.5 7.5 8 3l5.5 4.5M4 6.5V13h8V6.5" /></svg>',
    plus: '<svg viewBox="0 0 16 16"><path d="M8 3.5v9M3.5 8h9" /></svg>',
    dockin: '<svg viewBox="0 0 16 16"><path d="M7 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9M13.5 2.5 8.5 7.5M8.5 3.8v3.7h3.7" /></svg>',
    back: '<svg viewBox="0 0 16 16"><path d="M9.5 4 5.5 8l4 4" /></svg>',
    popout: '<svg viewBox="0 0 16 16"><path d="M9 2.5h4.5V7M13.5 2.5 8 8M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" /></svg>',
    fullscreen: '<svg viewBox="0 0 16 16"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>',
    fullscreenExit: '<svg viewBox="0 0 16 16"><path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5" /></svg>',
    tag: '<svg viewBox="0 0 16 16"><path d="M2.5 3.5h11v6h-4L8 12 6.5 9.5h-4z" /><path d="M5 6.5h6" /></svg>',
    hand: '<svg viewBox="0 0 16 16"><path d="M5.2 8.6V4.2a1 1 0 0 1 2 0V7.4M7.2 7V3.2a1 1 0 0 1 2 0V7M9.2 7V3.8a1 1 0 0 1 2 0v3.6M11.2 7.2a1 1 0 0 1 2 0v2.6c0 2.4-1.7 3.9-4 3.9H8.4c-1.3 0-2.3-.6-3-1.6L3.3 9.4a1 1 0 0 1 1.6-1.2l.3.4" /></svg>',
    trash: '<svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.4 4.5l.7 8.5h5.8l.7-8.5M6.9 7v3.6M9.1 7v3.6" /></svg>',
    layers: '<svg viewBox="0 0 16 16"><path d="M8 2.5 14 5.5 8 8.5 2 5.5z" /><path d="M2 8.5l6 3 6-3" /><path d="M2 11.2l6 3 6-3" /></svg>',
    brush: '<svg viewBox="0 0 16 16"><path d="M13.5 2.5 7.8 8.2M9.3 9.7 6.3 6.7M6.3 9.7c-1.6-.3-3 .7-3 2.3 0 .6-.3 1-.8 1.3 1.7.7 4.3.3 4.8-1.7" /></svg>',
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ICONS;
  else root.FlockletIcons = ICONS;
})(typeof window !== 'undefined' ? window : this);
