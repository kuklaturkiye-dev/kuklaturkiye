/* Karagöz types drawn as leather shadow figures (tasvir) in profile, facing right. */
(function (root) {
  var SKIN = "#E7B27C", INK = "#2A1A10";
  // a row of tiny holes along a line, like the punched decoration on a leather tasvir
  function dots(d, c) { return '<path d="' + d + '" fill="none" stroke="' + (c || "#FFF6DF") + '" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 7" opacity=".85"/>'; }
  function coat(color, trim) {
    return '<path d="M38 240 C44 196 70 172 100 168 C132 170 158 190 166 240 Z" fill="' + color + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M86 170 L104 214 L120 170" fill="' + trim + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      dots("M48 230 C54 200 74 182 98 178") + dots("M150 230 C146 204 132 186 112 180");
  }
  var HEAD = "M70 82 C70 56 96 46 120 50 C138 54 146 70 146 84 L160 104 L146 110 C149 117 147 123 141 127 C145 134 141 146 128 150 C110 156 86 150 76 136 C66 122 68 102 70 82 Z";
  function head(skin) { return '<path d="M88 150 L86 172 L116 172 L114 148 Z" fill="' + (skin || SKIN) + '" stroke="' + INK + '" stroke-width="3"/><path d="' + HEAD + '" fill="' + (skin || SKIN) + '" stroke="' + INK + '" stroke-width="3"/><path d="M90 100 C84 104 86 114 94 114" fill="none" stroke="' + INK + '" stroke-width="2.5"/>'; }
  function eye(big, sleepy) {
    if (big) return '<circle cx="127" cy="88" r="11" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><circle cx="131" cy="88" r="7" fill="' + INK + '"/>';
    if (sleepy) return '<path d="M117 89 C123 84 133 84 138 89" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><path d="M117 89 C124 92 132 92 138 89" fill="none" stroke="' + INK + '" stroke-width="2.5"/>';
    return '<path d="M117 88 C123 81 134 81 139 88 C133 94 123 94 117 88 Z" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><circle cx="131" cy="88" r="4" fill="' + INK + '"/>';
  }
  function brow(thick) { return '<path d="M115 ' + (thick ? 76 : 78) + ' C124 ' + (thick ? 68 : 73) + ' 136 ' + (thick ? 70 : 74) + ' 142 79" fill="none" stroke="' + INK + '" stroke-width="' + (thick ? 6 : 3) + '" stroke-linecap="round"/>'; }

  var F = {};
  F.karagoz = coat("#C0392B", "#F2B544") + head() +
    // round black beard and moustache
    '<path d="M92 128 C92 150 104 168 124 168 C146 168 158 150 152 130 C146 138 136 142 124 140 C110 140 100 134 92 128 Z" fill="' + INK + '"/>' +
    '<path d="M128 116 C138 112 150 114 156 120 C146 122 136 124 128 122 Z" fill="' + INK + '"/>' +
    eye(true) + brow(true) +
    // the işlik: a tall cap tipped back with a tassel
    '<path d="M68 86 C60 50 82 22 116 24 C140 26 150 46 146 62 C126 54 96 62 68 86 Z" fill="#F2B544" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M74 78 C96 60 124 54 146 62" fill="none" stroke="#C0392B" stroke-width="7"/>' + dots("M80 70 C100 46 120 36 138 40", "#7A1F12") +
    '<circle cx="70" cy="34" r="7" fill="#C0392B" stroke="' + INK + '" stroke-width="2.5"/><path d="M84 30 C78 28 74 30 72 33" stroke="' + INK + '" stroke-width="2.5" fill="none"/>';
  F.hacivat = coat("#2E7D5B", "#F2B544") + head() +
    // pointed beard
    '<path d="M92 128 C96 146 110 170 128 196 C134 172 150 150 152 130 C144 140 132 142 120 140 C108 138 98 134 92 128 Z" fill="' + INK + '"/>' +
    '<path d="M128 116 C138 113 148 115 154 120 C146 123 136 124 128 122 Z" fill="' + INK + '"/>' +
    eye() + brow() +
    // big white turban (kavuk) with folds
    '<path d="M64 86 C52 40 84 10 116 14 C148 18 160 48 148 72 C124 62 92 66 64 86 Z" fill="#FFF8EA" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M72 70 C92 54 124 50 148 60 M70 56 C92 40 122 36 146 46 M78 40 C96 28 120 26 138 32" fill="none" stroke="#C9B48A" stroke-width="3"/>' +
    '<path d="M66 84 C92 66 124 62 148 72 L150 80 C124 72 94 76 70 94 Z" fill="#2E7D5B" stroke="' + INK + '" stroke-width="2.5"/>';
  F.bekir = coat("#7A1F12", "#F2B544") + head("#D98A62") +
    // huge curled moustache
    '<path d="M126 116 C146 104 170 108 178 124 C182 134 172 138 166 132 C162 124 150 124 138 128 C132 130 126 126 126 116 Z" fill="' + INK + '"/>' +
    '<path d="M96 130 C104 144 120 150 140 146 C132 154 112 156 100 148 Z" fill="' + INK + '" opacity=".6"/>' +
    eye() + brow(true) +
    // red turban with a gold band
    '<path d="M64 88 C54 50 80 24 114 24 C142 26 156 46 148 70 C124 60 94 66 64 88 Z" fill="#C0392B" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M66 80 C92 60 126 56 150 66" fill="none" stroke="#F2B544" stroke-width="8"/>' + dots("M74 64 C96 44 122 38 142 44", "#FFE3A0") +
    // sword hilt over the shoulder
    '<path d="M150 236 L176 176" stroke="#9AA3AD" stroke-width="7" stroke-linecap="round"/><path d="M166 186 L186 196" stroke="' + INK + '" stroke-width="6" stroke-linecap="round"/>';
  F.zenne = '<path d="M30 240 C40 190 70 168 100 168 C134 170 162 192 170 240 Z" fill="#E06C9F" stroke="' + INK + '" stroke-width="3"/>' + dots("M42 232 C50 200 72 182 98 178") + dots("M158 232 C152 204 134 186 112 180") +
    '<path d="M86 170 L100 196 L116 170" fill="#FFD3E4" stroke="' + INK + '" stroke-width="2.5"/>' +
    head("#F1C9A0") + eye() +
    '<path d="M118 82 L114 76 M124 80 L122 74 M130 80 L130 74" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M140 128 C144 126 148 127 150 130 C146 132 142 132 140 128 Z" fill="#C0392B"/>' +
    '<circle cx="92" cy="122" r="5" fill="#F2B544" stroke="' + INK + '" stroke-width="2"/>' +
    // tall pointed hotoz with a veil falling behind
    '<path d="M70 82 C76 60 92 50 112 50 L60 -2 Z" fill="#8E3B8C" stroke="' + INK + '" stroke-width="3"/>' + dots("M70 70 L64 10", "#FFD3E4") +
    '<path d="M64 6 C30 40 26 110 40 168 C56 140 64 110 70 84 Z" fill="#FFD3E4" opacity=".85" stroke="' + INK + '" stroke-width="2"/>' +
    '<path d="M66 82 C90 66 120 58 146 66 L146 72 C120 66 92 74 70 90 Z" fill="#F2B544" stroke="' + INK + '" stroke-width="2"/>';
  F.celebi = coat("#2B5AA6", "#FFF4E0") + head() +
    '<path d="M128 117 C136 112 146 112 152 118 C156 114 160 114 162 118 C158 122 140 124 128 122 Z" fill="' + INK + '"/>' +
    eye() + brow() +
    // fez with a black tassel
    '<path d="M74 80 L82 30 L136 30 L142 66 C120 60 96 66 74 80 Z" fill="#C0392B" stroke="' + INK + '" stroke-width="3"/>' +
    '<ellipse cx="109" cy="30" rx="27" ry="6" fill="#A52E21" stroke="' + INK + '" stroke-width="2.5"/>' +
    '<path d="M109 28 C96 30 86 44 80 64" stroke="' + INK + '" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    // a flower in the lapel
    '<circle cx="132" cy="196" r="9" fill="#F2B544" stroke="' + INK + '" stroke-width="2"/><circle cx="132" cy="196" r="3.5" fill="#C0392B"/>';
  F.beberuhi = '<path d="M64 240 C68 214 82 200 100 198 C122 200 136 214 140 240 Z" fill="#E08A2E" stroke="' + INK + '" stroke-width="3"/>' + dots("M72 234 C76 216 86 208 98 206") +
    '<g transform="translate(0,30)">' + head() +
    '<path d="M146 98 L172 112 L148 116 Z" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="3"/>' +
    eye(true) + brow() +
    '<path d="M134 132 C140 136 146 134 148 130" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>' +
    // very tall pointed, striped hat
    '<path d="M68 86 C74 64 96 52 122 54 C136 56 144 64 146 72 L104 -38 Z" fill="#F2B544" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M76 70 L138 58 M86 40 L128 32 M94 14 L120 8 M100 -10 L112 -14" stroke="#C0392B" stroke-width="7"/>' +
    '<circle cx="104" cy="-40" r="7" fill="#C0392B" stroke="' + INK + '" stroke-width="2.5"/></g>';
  F.tiryaki = coat("#8A6A3D", "#E7D2A6") + head() +
    // long white beard
    '<path d="M90 126 C88 160 100 196 122 214 C130 188 148 160 152 130 C144 140 132 142 120 140 C106 138 96 132 90 126 Z" fill="#F4F0E6" stroke="' + INK + '" stroke-width="2.5"/>' +
    '<path d="M104 150 C108 170 116 186 122 200 M124 148 C126 166 124 182 122 196" fill="none" stroke="#C9C0AE" stroke-width="2.5"/>' +
    '<path d="M128 116 C138 113 148 115 154 120 C146 123 136 124 128 122 Z" fill="#F4F0E6" stroke="' + INK + '" stroke-width="2"/>' +
    eye(false, true) + '<path d="M115 78 C124 74 136 75 142 80" fill="none" stroke="#F4F0E6" stroke-width="5" stroke-linecap="round"/>' +
    // long pipe (çubuk) with a bowl
    '<path d="M146 124 L196 206" stroke="#6B4A2B" stroke-width="5" stroke-linecap="round"/><path d="M186 196 L204 196 L200 214 L190 214 Z" fill="#9C5A2E" stroke="' + INK + '" stroke-width="2.5"/>' +
    '<path d="M196 190 C192 178 200 172 196 160 C192 150 200 144 198 136" fill="none" stroke="#C9C0AE" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>' +
    // round brown kavuk
    '<path d="M66 86 C58 52 82 32 112 32 C140 34 152 52 146 72 C124 62 94 66 66 86 Z" fill="#6B4A2B" stroke="' + INK + '" stroke-width="3"/>' + dots("M74 72 C94 52 120 46 140 52", "#E7D2A6");
  F.laz = coat("#3A3F47", "#C0392B") + head() +
    // a long nose
    '<path d="M146 94 L184 114 L146 116 Z" fill="' + SKIN + '" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M134 120 C142 118 152 120 158 126 C148 128 138 128 134 124 Z" fill="' + INK + '"/>' +
    eye() + brow() +
    // black hood (başlık) with its tails wrapped round
    '<path d="M64 120 C52 70 72 34 110 30 C140 28 152 46 150 66 C128 58 96 62 70 90 C70 104 72 116 76 128 Z" fill="#1E1E22" stroke="' + INK + '" stroke-width="3"/>' +
    '<path d="M70 124 C56 150 54 176 66 200 C72 182 76 160 84 140 Z" fill="#1E1E22" stroke="' + INK + '" stroke-width="2.5"/>' + dots("M74 64 C94 44 120 38 142 44", "#9AA3AD") +
    // a little anchovy (hamsi)
    '<path d="M120 210 C134 202 152 202 166 210 C152 218 134 218 120 210 Z M166 210 L178 202 L178 218 Z" fill="#7FA6C9" stroke="' + INK + '" stroke-width="2"/><circle cx="128" cy="209" r="1.8" fill="' + INK + '"/>';

  var TYPES = [
    { id: "karagoz", name: "Karagöz", note: "Saf, dobra ve hazırcevap. Aklına geleni söyler, herkesi güldürür." },
    { id: "hacivat", name: "Hacivat", note: "Bilgiç ve kibar. Süslü sözlerle konuşur, Karagöz'le hep atışır." },
    { id: "bekir", name: "Tuzsuz Deli Bekir", note: "Mahallenin kabadayısı. O gelince herkes korkudan kaçışır!" },
    { id: "zenne", name: "Zenne", note: "Oyunlardaki kadın tiplerin adı. Hep süslü püslü giyinir." },
    { id: "celebi", name: "Çelebi", note: "Şık giyimli, kibar bir İstanbul beyefendisi." },
    { id: "beberuhi", name: "Beberuhi", note: "Kısa boylu, telaşlı ve şakacı. Sesi incecik!" },
    { id: "tiryaki", name: "Tiryaki", note: "Hep uykulu bir ihtiyar. Konuşurken bile uyuklar, uzun çubuğunu bırakmaz." },
    { id: "laz", name: "Laz", note: "Karadenizli, çok hızlı konuşan neşeli bir tip." }
  ];
  function svg(id) {
    return '<svg viewBox="-10 -50 220 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + F[id] + "</svg>";
  }
  root.KaragozTipleri = { TYPES: TYPES, svg: svg };
})(this);
