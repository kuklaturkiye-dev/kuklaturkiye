/* Karagöz types for the memory game: photos of Serkan Bilgin's own leather figures (tasvir). */
(function (root) {
  var TYPES = [
    { id: "karagoz", name: "Karagöz", note: "Saf, dobra ve hazırcevap. Aklına geleni söyler, herkesi güldürür." },
    { id: "hacivat", name: "Hacivat", note: "Bilgiç ve kibar. Süslü sözlerle konuşur, Karagöz'le hep atışır." },
    { id: "tuzsuz", name: "Tuzsuz Deli Bekir", note: "Mahallenin kabadayısı. O gelince herkes korkudan kaçışır!" },
    { id: "zenne", name: "Zenne", note: "Oyunlardaki kadın tiplerin adı. Hep süslü püslü giyinir." },
    { id: "celebi", name: "Çelebi", note: "Şık giyimli, kibar bir İstanbul beyefendisi." },
    { id: "beberuhi", name: "Beberuhi", note: "Kısa boylu, telaşlı ve şakacı. Sesi incecik!" },
    { id: "himmet", name: "Baba Himmet", note: "Omzunda baltasıyla gezen, odun kesen yaşlı ve sert bir adam." },
    { id: "laz", name: "Laz", note: "Karadenizli, çok hızlı konuşan neşeli bir tip."},
    { id: "arap", name: "Arap", note: "Uzak diyarlardan gelen, kendine özgü şivesiyle konuşan neşeli bir tip."}
  ];
  function img(id, name) { return '<img src="img/' + id + '.webp" alt="' + name + ' tasviri" draggable="false">'; }
  root.KaragozTipleri = { TYPES: TYPES, img: img };
})(this);
