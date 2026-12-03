// ============================================================================
// SVG 図解レンダリングエンジン（特集トポロジー ＋ 全25テーマ専用図解）
// ============================================================================

const TONES = {
  indigo: {
    fill: '#EDF2FA',
    stroke: '#1E468A',
    badgeBg: '#1E468A',
    badgeText: '#FFFFFF',
    text: '#162A4C',
  },
  sage: {
    fill: '#EBF5F0',
    stroke: '#246A52',
    badgeBg: '#246A52',
    badgeText: '#FFFFFF',
    text: '#163D30',
  },
  vermilion: {
    fill: '#FDF0EC',
    stroke: '#C83E20',
    badgeBg: '#C83E20',
    badgeText: '#FFFFFF',
    text: '#5D1E10',
  },
  ochre: {
    fill: '#FCF4E6',
    stroke: '#A96512',
    badgeBg: '#A96512',
    badgeText: '#FFFFFF',
    text: '#543209',
  },
  neutral: {
    fill: '#F5F2EB',
    stroke: '#9B9284',
    badgeBg: '#6E665B',
    badgeText: '#FFFFFF',
    text: '#2B2823',
  },
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function measureUnits(str) {
  let u = 0;
  for (const ch of str) {
    u += ch.charCodeAt(0) <= 0x7f ? 0.56 : 1;
  }
  return u;
}

// 日本語＋英数字トークンを自然に折り返す（"32GB"等の英数字途切れを防ぐ）
function wrapText(text, maxUnits = 16) {
  const tokens = String(text ?? '').match(/[A-Za-z0-9._/%+-]+|./g) || [];
  const lines = [];
  let current = '';
  let units = 0;

  for (const tok of tokens) {
    const w = measureUnits(tok);
    if (units + w > maxUnits && current.length > 0) {
      lines.push(current.trimEnd());
      current = tok.trimStart();
      units = measureUnits(current);
    } else {
      current += tok;
      units += w;
    }
  }
  if (current) lines.push(current.trimEnd());
  return lines;
}

function renderTspans(lines, x, lineHeight = 16) {
  return lines
    .map((line, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : lineHeight}">${esc(line)}</tspan>`)
    .join('');
}

// ----------------------------------------------------------------------------
// 1. 特集：ネットワーク機器インタラクティブ接続図 SVG（860px ワイド配置）
// ----------------------------------------------------------------------------
export function renderNetworkTopologySVG(pattern, selectedDeviceId) {
  const W = 860;
  const H = 228;
  const linkStyles = {
    optical: { stroke: '#246A52', dash: '', width: 3.2, badgeFill: '#EBF5F0', badgeText: '#246A52' },
    analog: { stroke: '#A96512', dash: '6 4', width: 2.8, badgeFill: '#FCF4E6', badgeText: '#A96512' },
    ethernet: { stroke: '#1E468A', dash: '', width: 2.8, badgeFill: '#EDF2FA', badgeText: '#1E468A' },
    wifi: { stroke: '#1E468A', dash: '4 4', width: 2.6, badgeFill: '#EDF2FA', badgeText: '#1E468A' },
  };

  const linksSvg = pattern.links
    .map((lnk) => {
      const a = pattern.nodes[lnk.from];
      const b = pattern.nodes[lnk.to];
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x;
      const y2 = b.y + b.h / 2;
      const gap = Math.max(24, x2 - x1);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const st = linkStyles[lnk.style] || linkStyles.ethernet;
      const pillW = Math.min(gap - 8, Math.max(46, Math.ceil(measureUnits(lnk.label) * 11.5) + 14));

      return `
        <g class="topo-link">
          <line x1="${x1 + 2}" y1="${y1}" x2="${x2 - 8}" y2="${y2}"
                stroke="${st.stroke}" stroke-width="${st.width}"
                ${st.dash ? `stroke-dasharray="${st.dash}"` : ''} />
          <polygon points="${x2 - 2},${y2} ${x2 - 11},${y2 - 5} ${x2 - 11},${y2 + 5}" fill="${st.stroke}" />
          <rect x="${mx - pillW / 2}" y="${my - 28}" width="${pillW}" height="19" rx="9.5"
                fill="${st.badgeFill}" stroke="${st.stroke}" stroke-width="0.9" />
          <text x="${mx}" y="${my - 15}" text-anchor="middle"
                font-size="10.2" font-weight="700" fill="${st.badgeText}">${esc(lnk.label)}</text>
        </g>
      `;
    })
    .join('');

  const nodesSvg = pattern.nodes
    .map((node) => {
      const isInteractive = Boolean(node.deviceId);
      const isSelected = isInteractive && node.deviceId === selectedDeviceId;
      const tone = TONES[node.accent || 'neutral'];
      const cx = node.x + node.w / 2;

      if (!isInteractive) {
        return `
          <g class="topo-static-node">
            <rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="10"
                  fill="#F6F3EC" stroke="#C5BDB0" stroke-width="1.4" stroke-dasharray="4 3" />
            <text x="${cx}" y="${node.y + 35}" text-anchor="middle"
                  font-size="12.5" font-weight="700" fill="#2A303B">${esc(node.title)}</text>
            <text x="${cx}" y="${node.y + 55}" text-anchor="middle"
                  font-size="11" fill="#5D6675">${esc(node.sub)}</text>
          </g>
        `;
      }

      const selectedRing = isSelected
        ? `<rect x="${node.x - 4}" y="${node.y - 4}" width="${node.w + 8}" height="${node.h + 8}" rx="14"
                 fill="none" stroke="${tone.stroke}" stroke-width="2" stroke-opacity="0.32" />`
        : '';

      const selectedPill = isSelected
        ? `<rect x="${cx - 34}" y="${node.y + node.h + 8}" width="68" height="20" rx="10" fill="${tone.stroke}" />
           <text x="${cx}" y="${node.y + node.h + 21.5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#FFFFFF">▲ 選択中</text>`
        : `<text x="${cx}" y="${node.y + node.h + 19}" text-anchor="middle" font-size="10.5" fill="#7D8696">クリックで詳細</text>`;

      return `
        <g class="topo-node ${isSelected ? 'is-selected' : ''}"
           data-device-id="${esc(node.deviceId)}"
           role="button" tabindex="0"
           aria-label="${esc(node.title)}の詳細を表示">
          ${selectedRing}
          <rect class="topo-node-box" x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="11"
                fill="${isSelected ? tone.fill : '#FFFFFF'}" stroke="${tone.stroke}" stroke-width="${isSelected ? 2.6 : 1.7}" />
          <rect x="${node.x + 12}" y="${node.y + 11}" width="${node.w - 24}" height="20" rx="10"
                fill="${tone.badgeBg}" />
          <text x="${cx}" y="${node.y + 24.5}" text-anchor="middle"
                font-size="10.5" font-weight="700" fill="${tone.badgeText}">${esc(node.role)}</text>
          <text x="${cx}" y="${node.y + 54}" text-anchor="middle"
                font-size="14.5" font-weight="700" fill="#1B2028">${esc(node.title)}</text>
          <text x="${cx}" y="${node.y + 74}" text-anchor="middle"
                font-size="11.2" fill="#4B5565">${esc(node.sub)}</text>
          ${selectedPill}
        </g>
      `;
    })
    .join('');

  return `
    <svg class="topology-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"
         role="img" aria-label="${esc(pattern.label)}のネットワーク接続図">
      <rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#FDFCF9" />
      <text x="20" y="24" font-size="11.5" font-weight="700" fill="#6E7887">← 外（電柱・インターネット側）</text>
      <text x="${W - 20}" y="24" text-anchor="end" font-size="11.5" font-weight="700" fill="#6E7887">家の中（端末側） →</text>
      <line x1="20" y1="34" x2="${W - 20}" y2="34" stroke="#EBE5DA" stroke-width="1" />
      ${nodesSvg}
      ${linksSvg}
    </svg>
  `;
}

// ----------------------------------------------------------------------------
// 2. 各トピック専用ビジュアル図解（7アーキタイプ対応）
// ----------------------------------------------------------------------------
export function renderTopicDiagramSVG(diagram) {
  if (!diagram) return '';
  switch (diagram.type) {
    case 'flow':
      return renderFlowDiagram(diagram);
    case 'layers':
      return renderLayersDiagram(diagram);
    case 'venn':
      return renderVennDiagram(diagram);
    case 'matrix':
      return renderMatrixDiagram(diagram);
    case 'axis':
      return renderAxisDiagram(diagram);
    case 'cups':
      return renderCupsDiagram(diagram);
    case 'cards':
      return renderCardsDiagram(diagram);
    default:
      return '';
  }
}

function renderFlowDiagram(d) {
  const n = d.steps.length;
  const W = 820;
  const padX = 16;
  const gap = n >= 5 ? 24 : 36;
  const boxW = Math.floor((W - padX * 2 - gap * (n - 1)) / n);
  const boxH = 114;
  const hasEdges = Array.isArray(d.edges) && d.edges.some(Boolean);
  const topY = hasEdges ? 44 : 22;
  const hasFoot = Boolean(d.footnote);
  const H = topY + boxH + (hasFoot ? 54 : 22);

  const arrowsSvg = (d.edges || [])
    .map((_, i) => {
      const x1 = padX + i * (boxW + gap) + boxW;
      const x2 = x1 + gap;
      const cy = topY + boxH / 2;
      return `
        <line x1="${x1 + 2}" y1="${cy}" x2="${x2 - 7}" y2="${cy}" stroke="#6E7887" stroke-width="2" />
        <polygon points="${x2 - 1},${cy} ${x2 - 9},${cy - 4.5} ${x2 - 9},${cy + 4.5}" fill="#6E7887" />
      `;
    })
    .join('');

  // エッジラベルはボックス上部に専用ピル＋破線ガイドで配置し、絶対に重ならないようにする
  const edgePillsSvg = (d.edges || [])
    .map((label, i) => {
      if (!label) return '';
      const x1 = padX + i * (boxW + gap) + boxW;
      const x2 = x1 + gap;
      const mx = (x1 + x2) / 2;
      const cy = topY + boxH / 2;
      const pillW = Math.max(54, Math.ceil(measureUnits(label) * 10.6) + 16);
      return `
        <line x1="${mx}" y1="30" x2="${mx}" y2="${cy - 4}" stroke="#B8B0A2" stroke-width="1" stroke-dasharray="2.5 2.5" />
        <rect x="${mx - pillW / 2}" y="10" width="${pillW}" height="20" rx="10" fill="#F3EFE7" stroke="#D7CFC2" stroke-width="1" />
        <text x="${mx}" y="23.5" text-anchor="middle" font-size="10" font-weight="700" fill="#475262">${esc(label)}</text>
      `;
    })
    .join('');

  const boxesSvg = d.steps
    .map((st, i) => {
      const x = padX + i * (boxW + gap);
      const cx = x + boxW / 2;
      const tone = TONES[st.tone || 'neutral'];
      const maxChars = n >= 5 ? 9.5 : 12.5;
      const subLines = wrapText(st.sub, maxChars);

      return `
        <g>
          <rect x="${x}" y="${topY}" width="${boxW}" height="${boxH}" rx="10"
                fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.6" />
          <rect x="${x + 10}" y="${topY + 10}" width="${boxW - 20}" height="19" rx="9.5"
                fill="${tone.badgeBg}" />
          <text x="${cx}" y="${topY + 23}" text-anchor="middle"
                font-size="10" font-weight="700" fill="${tone.badgeText}">${esc(st.badge)}</text>
          <text x="${cx}" y="${topY + 51}" text-anchor="middle"
                font-size="${n >= 5 ? 12.5 : 13.8}" font-weight="700" fill="#1B2028">${esc(st.title)}</text>
          <text x="${cx}" y="${topY + 72}" text-anchor="middle"
                font-size="11" fill="#465060">${renderTspans(subLines, cx, 15)}</text>
        </g>
      `;
    })
    .join('');

  const footSvg = hasFoot
    ? `<rect x="${padX}" y="${topY + boxH + 14}" width="${W - padX * 2}" height="28" rx="6" fill="#F3EFE7" />
       <text x="${W / 2}" y="${topY + boxH + 32}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#3D4655">${esc(d.footnote)}</text>`
    : '';

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      ${arrowsSvg}
      ${boxesSvg}
      ${edgePillsSvg}
      ${footSvg}
    </svg>
  `;
}

function renderLayersDiagram(d) {
  const W = 820;
  const padX = 20;
  const rowH = 58;
  const gap = 10;
  const topY = 16;
  const H = topY * 2 + d.layers.length * rowH + (d.layers.length - 1) * gap;

  const rows = d.layers
    .map((layer, idx) => {
      const y = topY + idx * (rowH + gap);
      const tone = TONES[layer.tone || 'neutral'];
      return `
        <g>
          <rect x="${padX}" y="${y}" width="${W - padX * 2}" height="${rowH}" rx="8"
                fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.4" />
          <rect x="${padX}" y="${y}" width="7" height="${rowH}" rx="3" fill="${tone.stroke}" />
          <text x="${padX + 20}" y="${y + 24}" font-size="13.5" font-weight="700" fill="#1B2028">${esc(layer.title)}</text>
          <text x="${padX + 20}" y="${y + 44}" font-size="11.5" fill="#4A5464">${esc(layer.sub)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      ${rows}
    </svg>
  `;
}

function renderVennDiagram(d) {
  const W = 820;
  const count = d.rings.length;
  const H = 74 + count * 60;

  const shells = d.rings
    .map((ring, idx) => {
      const insetX = 18 + idx * 34;
      const topY = 16 + idx * 58;
      const w = W - insetX * 2;
      const h = H - topY - 14 - (count - 1 - idx) * 6;
      const tone = TONES[ring.tone || 'neutral'];

      return `
        <g>
          <rect x="${insetX}" y="${topY}" width="${w}" height="${h}" rx="14"
                fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.8" />
          <rect x="${insetX + 14}" y="${topY + 11}" width="10" height="10" rx="5" fill="${tone.stroke}" />
          <text x="${insetX + 32}" y="${topY + 21}" font-size="14" font-weight="700" fill="${tone.text}">${esc(ring.label)}</text>
          <text x="${insetX + 32}" y="${topY + 41}" font-size="11.5" fill="#475262">${esc(ring.sub)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      ${shells}
    </svg>
  `;
}

function renderMatrixDiagram(d) {
  const W = 820;
  const H = 336;
  const plot = { x: 86, y: 24, w: 700, h: 262 };
  const midX = plot.x + plot.w / 2;
  const midY = plot.y + plot.h / 2;

  const pointsSvg = d.points
    .map((pt) => {
      const px = plot.x + (pt.x / 100) * plot.w;
      const py = plot.y + ((100 - pt.y) / 100) * plot.h;
      const tone = TONES[pt.tone || 'indigo'];
      const alignLeft = pt.pos ? pt.pos === 'left' : pt.x > 64;
      const labelW = 184;
      const labelH = 42;
      const lx = alignLeft ? px - labelW - 14 : px + 14;
      const ly = Math.max(plot.y + 6, Math.min(plot.y + plot.h - labelH - 6, py - labelH / 2));

      return `
        <g>
          <line x1="${px}" y1="${py}" x2="${alignLeft ? lx + labelW : lx}" y2="${ly + labelH / 2}"
                stroke="${tone.stroke}" stroke-width="1.3" stroke-opacity="0.55" />
          <circle cx="${px}" cy="${py}" r="8" fill="${tone.stroke}" stroke="#FFFFFF" stroke-width="2.5" />
          <rect x="${lx}" y="${ly}" width="${labelW}" height="${labelH}" rx="7"
                fill="#FFFFFF" stroke="${tone.stroke}" stroke-width="1.4" />
          <text x="${lx + 10}" y="${ly + 18}" font-size="12" font-weight="700" fill="${tone.text}">${esc(pt.name)}</text>
          <text x="${lx + 10}" y="${ly + 33}" font-size="10.2" fill="#556070">${esc(pt.sub)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      <rect x="${plot.x}" y="${plot.y}" width="${plot.w}" height="${plot.h}" rx="6"
            fill="#FFFFFF" stroke="#E5DFD5" stroke-width="1.2" />
      <line x1="${midX}" y1="${plot.y}" x2="${midX}" y2="${plot.y + plot.h}" stroke="#E5DFD5" stroke-dasharray="4 4" />
      <line x1="${plot.x}" y1="${midY}" x2="${plot.x + plot.w}" y2="${midY}" stroke="#E5DFD5" stroke-dasharray="4 4" />
      <line x1="${plot.x}" y1="${plot.y + plot.h}" x2="${plot.x + plot.w}" y2="${plot.y + plot.h}" stroke="#475262" stroke-width="1.6" />
      <line x1="${plot.x}" y1="${plot.y}" x2="${plot.x}" y2="${plot.y + plot.h}" stroke="#475262" stroke-width="1.6" />
      <text x="${plot.x + plot.w / 2}" y="${H - 14}" text-anchor="middle" font-size="12" font-weight="700" fill="#3D4655">${esc(d.xLabel)}</text>
      <text x="24" y="${plot.y + plot.h / 2}" text-anchor="middle" font-size="12" font-weight="700" fill="#3D4655"
            transform="rotate(-90 24 ${plot.y + plot.h / 2})">${esc(d.yLabel)}</text>
      ${pointsSvg}
    </svg>
  `;
}

function renderAxisDiagram(d) {
  const W = 820;
  const H = 252;
  const startX = 48;
  const endX = 772;
  const barY = 126;

  const stopsSvg = d.stops
    .map((st, i) => {
      const cx = startX + (st.pos / 100) * (endX - startX);
      const tone = TONES[st.tone || 'indigo'];
      const isTop = i % 2 === 0;
      const cardW = d.stops.length >= 4 ? 196 : 232;
      const cardH = 64;
      const cardX = Math.max(14, Math.min(W - cardW - 14, cx - cardW / 2));
      const cardY = isTop ? barY - 36 - cardH : barY + 34;
      const subLines = wrapText(st.sub, d.stops.length >= 4 ? 15 : 18);

      return `
        <g>
          <line x1="${cx}" y1="${barY}" x2="${cx}" y2="${isTop ? cardY + cardH : cardY}"
                stroke="${tone.stroke}" stroke-width="1.8" />
          <circle cx="${cx}" cy="${barY}" r="7.5" fill="${tone.stroke}" stroke="#FFFFFF" stroke-width="2.5" />
          <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="8"
                fill="${tone.fill}" stroke="${tone.stroke}" stroke-width="1.5" />
          <text x="${cardX + cardW / 2}" y="${cardY + 22}" text-anchor="middle"
                font-size="12.2" font-weight="700" fill="${tone.text}">${esc(st.label)}</text>
          <text x="${cardX + cardW / 2}" y="${cardY + 41}" text-anchor="middle"
                font-size="10.4" fill="#465060">${renderTspans(subLines, cardX + cardW / 2, 14)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      <defs>
        <linearGradient id="axisGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#246A52" />
          <stop offset="50%" stop-color="#A96512" />
          <stop offset="100%" stop-color="#C83E20" />
        </linearGradient>
      </defs>
      <rect x="${startX}" y="${barY - 3.5}" width="${endX - startX}" height="7" rx="3.5" fill="url(#axisGrad)" />
      <polygon points="${endX + 8},${barY} ${endX - 2},${barY - 6} ${endX - 2},${barY + 6}" fill="#C83E20" />
      <text x="${startX}" y="${barY - 14}" font-size="10.5" font-weight="700" fill="#5A6372">◀ ${esc(d.axisLeft)}</text>
      <text x="${endX}" y="${barY - 14}" text-anchor="end" font-size="10.5" font-weight="700" fill="#5A6372">${esc(d.axisRight)} ▶</text>
      ${stopsSvg}
    </svg>
  `;
}

function renderCardsDiagram(d) {
  const W = 820;
  const padX = 18;
  const groupGap = 14;
  let curY = 16;
  const groupSvgs = [];

  for (const grp of d.groups) {
    const tone = TONES[grp.accent || 'indigo'];
    const n = grp.cards.length;
    const innerPad = 14;
    const cardGap = 12;
    const availW = W - padX * 2 - innerPad * 2;
    const cardW = Math.floor((availW - cardGap * (n - 1)) / n);
    const maxChars = n === 1 ? 56 : n === 2 ? 24 : 16;

    const lineCounts = grp.cards.map((c) => wrapText(c.detail, maxChars).length);
    const maxLines = Math.max(...lineCounts, 2);
    const cardH = 38 + maxLines * 16 + 12;
    const grpH = 36 + cardH + 14;

    const cardsMarkup = grp.cards
      .map((card, idx) => {
        const cx = padX + innerPad + idx * (cardW + cardGap);
        const cy = curY + 36;
        const lines = wrapText(card.detail, maxChars);
        return `
          <rect x="${cx}" y="${cy}" width="${cardW}" height="${cardH}" rx="8"
                fill="#FFFFFF" stroke="${tone.stroke}" stroke-width="1.3" />
          <text x="${cx + 12}" y="${cy + 22}" font-size="13" font-weight="700" fill="${tone.text}">${esc(card.name)}</text>
          <text x="${cx + 12}" y="${cy + 42}" font-size="11.2" fill="#4A5464">${renderTspans(lines, cx + 12, 16)}</text>
        `;
      })
      .join('');

    groupSvgs.push(`
      <g>
        <rect x="${padX}" y="${curY}" width="${W - padX * 2}" height="${grpH}" rx="10"
              fill="${tone.fill}" stroke="${tone.stroke}" stroke-opacity="0.45" stroke-width="1.2" />
        <text x="${padX + 14}" y="${curY + 23}" font-size="12" font-weight="700" fill="${tone.text}">${esc(grp.title)}</text>
        ${cardsMarkup}
      </g>
    `);

    curY += grpH + groupGap;
  }

  let connectorSvg = '';
  if (d.connectorLabel) {
    connectorSvg = `
      <rect x="${padX}" y="${curY - 2}" width="${W - padX * 2}" height="32" rx="6" fill="#1E468A" />
      <text x="${W / 2}" y="${curY + 18.5}" text-anchor="middle" font-size="11.8" font-weight="700" fill="#FFFFFF">${esc(d.connectorLabel)}</text>
    `;
    curY += 44;
  }

  const H = curY + 4;
  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      ${groupSvgs.join('')}
      ${connectorSvg}
    </svg>
  `;
}

function renderCupsDiagram(d) {
  const W = 820;
  const H = 256;
  const count = d.cups.length;
  const colW = (W - 36) / count;
  const cupW = 104;
  const cupH = 148;
  const cupTop = 34;

  const cupsSvg = d.cups
    .map((cup, i) => {
      const centerX = 18 + colW * i + colW / 2;
      const leftX = centerX - cupW / 2;
      const clipId = `cupClip-${i}`;
      let yCursor = cupTop;

      const layersMarkup = cup.layers
        .map((layer) => {
          const lh = (layer.pct / 100) * cupH;
          const midY = yCursor + lh / 2 + 4;
          const rect = `
            <rect x="${leftX}" y="${yCursor}" width="${cupW}" height="${lh + 0.5}" fill="${layer.color}" />
            <text x="${centerX}" y="${midY}" text-anchor="middle"
                  font-size="${lh < 22 ? 9.5 : 10.8}" font-weight="700" fill="${layer.text}">${esc(layer.label)}</text>
          `;
          yCursor += lh;
          return rect;
        })
        .join('');

      return `
        <g>
          <defs>
            <clipPath id="${clipId}">
              <path d="M ${leftX} ${cupTop} L ${leftX + cupW} ${cupTop} L ${leftX + cupW - 10} ${cupTop + cupH} Q ${centerX} ${cupTop + cupH + 6} ${leftX + 10} ${cupTop + cupH} Z" />
            </clipPath>
          </defs>
          <path d="M ${leftX + cupW - 2} ${cupTop + 28} C ${leftX + cupW + 22} ${cupTop + 28}, ${leftX + cupW + 22} ${cupTop + 92}, ${leftX + cupW - 6} ${cupTop + 92}"
                fill="none" stroke="#8C7E70" stroke-width="4.5" stroke-linecap="round" />
          <g clip-path="url(#${clipId})">${layersMarkup}</g>
          <path d="M ${leftX} ${cupTop} L ${leftX + cupW} ${cupTop} L ${leftX + cupW - 10} ${cupTop + cupH} Q ${centerX} ${cupTop + cupH + 6} ${leftX + 10} ${cupTop + cupH} Z"
                fill="none" stroke="#6E6256" stroke-width="2" />
          <ellipse cx="${centerX}" cy="${cupTop + cupH + 10}" rx="56" ry="5.5" fill="#E6DED2" stroke="#B6AB9B" stroke-width="1.2" />
          <text x="${centerX}" y="${cupTop + cupH + 38}" text-anchor="middle" font-size="13.2" font-weight="700" fill="#1B2028">${esc(cup.name)}</text>
          <text x="${centerX}" y="${cupTop + cupH + 56}" text-anchor="middle" font-size="10.8" fill="#6E7887">${esc(cup.origin)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(d.caption)}">
      <rect width="${W}" height="${H}" rx="8" fill="#FDFCF9" />
      ${cupsSvg}
    </svg>
  `;
}
