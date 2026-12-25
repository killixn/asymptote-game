// Editor tool icons, drawn like the objects they place: the red target of the
// game, a black rock, a black wall; plus a pointer and an eraser.

const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const TOOL_ICONS = {
  select: svg('<path d="M6 3.5 L6 19 L10 15.2 L12.6 21 L15.2 19.8 L12.6 14.2 L18 14 Z" class="ti-ink-line"/>'),
  target: svg(
    '<circle cx="12" cy="12" r="6.5" class="ti-target"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" class="ti-notch"/><circle cx="12" cy="12" r="1.8" class="ti-dot"/>',
  ),
  asteroid: svg('<circle cx="12" cy="12" r="8" class="ti-ink"/>'),
  wall: svg('<rect x="8.5" y="3" width="7" height="18" rx="1" class="ti-ink"/>'),
  erase: svg('<path d="M3.5 15.5 L12.5 6.5 L19.5 13.5 L13 20 H8 Z" class="ti-line"/><path d="M3.5 15.5 L8 11 L15 18 L13 20 H8 Z" class="ti-eraser"/><path d="M13 20 H21" class="ti-line"/>'),
} as const;
