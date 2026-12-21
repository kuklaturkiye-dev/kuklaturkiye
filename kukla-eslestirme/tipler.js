/* Marionettes for the memory game: photos of puppets from the Kukla Türkiye collection (all for sale). */
(function (root) {
  var TYPES = [
    { id: "asci", name: "Aşçı", note: "Tahta kaşığıyla mutfağın ustası. Dilini şapırdatıp yemeğin tadına bakıyor!" },
    { id: "noel-baba", name: "Noel Baba", note: "Bembeyaz sakalı ve kırmızı şapkasıyla yılbaşının neşeli kuklası." },
    { id: "ibis", name: "İbiş", note: "Mavi yelekli İbiş: hazırcevap, şakacı, biraz da sakar!" },
    { id: "palyaco-kirmizi", name: "Kırmızı Palyaço", note: "Tahta elleri ve kareli pantolonuyla zıp zıp zıplayan palyaço." },
    { id: "palyaco-yesil", name: "Yeşil Palyaço", note: "Yeşil şapkalı, kocaman papyonlu, hep gülen bir palyaço." },
    { id: "clown", name: "Clown", note: "Masmavi saçları dimdik! Kırmızı burnuyla sahnenin en renklisi." },
    { id: "beyaz-sac", name: "Beyaz Saçlı Palyaço", note: "Yüzü biraz hüzünlü ama herkesi güldürmeyi çok iyi bilir." },
    { id: "sari-ibis", name: "Sarı Yelekli İbiş", note: "Sarı yeleği, kırmızı külahı ve kocaman bıyığıyla İbiş yine iş başında!" },
    { id: "kadin-asci", name: "Kadın Aşçı", note: "Önlüğünü bağlamış, hamur açmaya hazır neşeli bir aşçı." },
    { id: "pinokyo", name: "Pinokyo", note: "Tahtadan oyulmuş çocuk. Yalan söyleyince burnu uzar!" },
    { id: "gepetto", name: "Geppetto Usta", note: "Pinokyo'yu tahtadan oyan, gözlüklü, iyi kalpli yaşlı usta." },
    { id: "uzun-burun", name: "Uzun Burun", note: "Tahta gövdeli, sivri şapkalı, burnu tam bir karış!" }
  ];
  function img(id, name) { return '<img src="img/' + id + '.webp" alt="' + name + ' kuklası" draggable="false">'; }
  var WA = "https://wa.me/905053257032?text=";
  function sale(name) { return WA + encodeURIComponent("Merhaba, Kukla Türkiye sitesinde gördüğüm satılık " + name + " kuklası hakkında bilgi almak istiyorum."); }
  root.KaragozTipleri = { TYPES: TYPES, img: img, sale: sale };
})(this);
