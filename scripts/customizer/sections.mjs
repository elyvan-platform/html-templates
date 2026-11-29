// Secções declarativas: layout (ordem, visibilidade, variantes) validado contra o manifesto.
const record = value => value && typeof value === "object" && !Array.isArray(value);

export const sectionsOf = manifest => manifest.sections ?? [];

export function defaultLayout(manifest) {
  return { order: sectionsOf(manifest).map(section => section.id), hidden: [], variants: {} };
}

export function isDefaultLayout(manifest, layout) {
  if (!layout) return true;
  const base = defaultLayout(manifest);
  return layout.order.length === base.order.length && layout.order.every((id, index) => id === base.order[index])
    && layout.hidden.length === 0 && Object.keys(layout.variants).length === 0;
}

// Normaliza `raw` (pode ser parcial ou conter lixo). Devolve { layout, errors, unknown }.
export function validateLayout(manifest, raw) {
  const sections = sectionsOf(manifest);
  const byId = new Map(sections.map(section => [section.id, section]));
  const errors = [];
  let unknown = false;
  if (raw === undefined || raw === null) return { layout: defaultLayout(manifest), errors, unknown };
  if (!record(raw)) return { layout: defaultLayout(manifest), errors: ["Layout inválido."], unknown };
  unknown = Object.keys(raw).some(key => !["order", "hidden", "variants"].includes(key));
  const ids = value => Array.isArray(value) && value.every(item => typeof item === "string");

  let order = [];
  if (raw.order !== undefined) {
    if (!ids(raw.order)) errors.push("A ordem das secções é inválida.");
    else {
      if (new Set(raw.order).size !== raw.order.length) errors.push("A ordem das secções tem repetições.");
      if (raw.order.some(id => !byId.has(id))) unknown = true;
      order = raw.order.filter(id => byId.has(id) && !byId.get(id).locked);
    }
  }
  // As secções fixas mantêm o seu lugar; as restantes preenchem os outros lugares pela ordem pedida.
  const movable = [...new Set(order)];
  for (const section of sections) if (!section.locked && !movable.includes(section.id)) movable.push(section.id);
  let next = 0;
  const finalOrder = sections.map(section => section.locked ? section.id : movable[next++]);

  const hidden = [];
  if (raw.hidden !== undefined) {
    if (!ids(raw.hidden)) errors.push("A lista de secções ocultas é inválida.");
    else {
      for (const id of raw.hidden) {
        const section = byId.get(id);
        if (!section) unknown = true;
        else if (section.locked) continue;
        else if (!section.optional) errors.push(`A secção «${section.label}» não pode ser ocultada.`);
        else hidden.push(id);
      }
    }
  }

  const variants = {};
  if (raw.variants !== undefined) {
    if (!record(raw.variants)) errors.push("As variantes são inválidas.");
    else {
      for (const [id, variant] of Object.entries(raw.variants)) {
        const section = byId.get(id);
        if (!section) unknown = true;
        else if (variant === "default") continue;
        else if (typeof variant !== "string" || !section.variants?.some(item => item.id === variant)) {
          errors.push(`A variante de «${section.label}» não existe.`);
        } else variants[id] = variant;
      }
    }
  }
  return {
    layout: {
      order: finalOrder,
      hidden: sections.map(section => section.id).filter(id => hidden.includes(id)),
      variants: Object.fromEntries(sections.filter(section => variants[section.id]).map(section => [section.id, variants[section.id]])),
    },
    errors,
    unknown,
  };
}

function occurrences(text, literal) {
  const ranges = [];
  let at = text.indexOf(literal);
  while (at !== -1) {
    ranges.push([at, at + literal.length]);
    at = text.indexOf(literal, at + 1);
  }
  return ranges;
}

// Localiza secções e ligações no original. Lança erros em português se uma âncora for inválida.
export function locateSections(text, manifest) {
  const located = [];
  let previousEnd = 0;
  for (const section of sectionsOf(manifest)) {
    const starts = occurrences(text, section.start);
    if (starts.length !== 1) throw new Error(`Âncora inválida da secção «${section.label}».`);
    const [start, tagEnd] = starts[0];
    const close = text.indexOf("</section>", tagEnd);
    if (close === -1) throw new Error(`A secção «${section.label}» não tem fim.`);
    const end = close + "</section>".length;
    if (text.slice(tagEnd, end).includes("<section")) throw new Error(`A secção «${section.label}» contém outra secção.`);
    if (start < previousEnd) throw new Error(`A secção «${section.label}» está fora de ordem.`);
    previousEnd = end;
    let nav = null;
    if (section.nav) {
      const found = occurrences(text, section.nav);
      if (found.length !== 1) throw new Error(`Ligação de navegação inválida da secção «${section.label}».`);
      nav = found[0];
    }
    const links = (section.links ?? []).flatMap(link => {
      const found = occurrences(text, link);
      if (!found.length) throw new Error(`Ligação inválida da secção «${section.label}».`);
      return found;
    });
    located.push({ section, start, end, tagRange: [start, tagEnd], nav, links });
  }
  return located;
}

export function variantOf(section, layout) {
  return section.variants?.find(variant => variant.id === layout.variants[section.id]) ?? null;
}

export function variantCss(manifest, layout) {
  const css = sectionsOf(manifest).filter(section => !layout.hidden.includes(section.id))
    .map(section => variantOf(section, layout)?.css).filter(Boolean);
  return css.length ? `\n/* Variantes de secção (personalizador) */\n${css.join("\n")}\n` : "";
}

export function addClass(tag, className) {
  const match = /\bclass="([^"]*)"/.exec(tag);
  if (!match) throw new Error("A etiqueta da secção não tem atributo class.");
  return tag.replace(match[0], `class="${match[1]} ${className}"`);
}

// Edições de layout sobre o original: { start, end, replacement } (replacement null = sem alteração).
export function layoutEdits(located, layout) {
  const edits = [];
  const hidden = new Set(layout.hidden);
  const movable = located.filter(item => !item.section.locked);
  const navSlots = movable.filter(item => item.nav).sort((a, b) => a.nav[0] - b.nav[0]);
  // Com a ordem original, o menu mantém a sua ordem própria; depois de reordenar, segue a das secções.
  const sameOrder = layout.order.every((id, index) => id === located[index].section.id);
  const navOrder = (sameOrder ? navSlots : layout.order.map(id => movable.find(item => item.section.id === id)))
    .filter(item => item?.nav && !hidden.has(item.section.id));
  navSlots.forEach((slot, index) => {
    const source = navOrder[index];
    edits.push({ start: slot.nav[0], end: slot.nav[1], replacement: source ? (source === slot ? null : source.section.nav) : "" });
  });
  for (const item of located) {
    const variant = variantOf(item.section, layout);
    edits.push({
      start: item.tagRange[0], end: item.tagRange[1],
      replacement: variant && !hidden.has(item.section.id) ? addClass(item.section.start, variant.class) : null,
    });
    if (item.nav && item.section.locked) edits.push({ start: item.nav[0], end: item.nav[1], replacement: null });
    for (const [start, end] of item.links) edits.push({ start, end, replacement: hidden.has(item.section.id) ? "" : null });
  }
  return edits;
}
