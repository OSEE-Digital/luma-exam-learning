// Original A1 teaching content for Sinau; no Duolingo assets or question bank.
export const units = [
  {
    id: "u1",
    number: 1,
    title: "Halo, dunia!",
    subtitle: "Kenalan, sapaan, dan hal-hal kecil",
    color: "green",
    guide:
      "Gunakan I am untuk memperkenalkan diri. You berarti kamu, dan my berarti milik saya.",
  },
  {
    id: "u2",
    number: 2,
    title: "Hari-hari seru",
    subtitle: "Makan, rumah, dan rutinitasmu",
    color: "orange",
    guide:
      "Pola dasar kalimat: subjek + kata kerja + objek. Contoh: I drink water.",
  },
  {
    id: "u3",
    number: 3,
    title: "Pergi menjelajah",
    subtitle: "Arah, tempat, dan perjalanan",
    color: "blue",
    guide:
      "Where berarti di mana. Gunakan on the left untuk di sebelah kiri dan near untuk dekat.",
  },
  {
    id: "u4",
    number: 4,
    title: "Cerita tentangmu",
    subtitle: "Hobi, perasaan, dan rencana",
    color: "violet",
    guide:
      "I like digunakan untuk hal yang kamu sukai. Untuk rencana, coba I want to + kata kerja.",
  },
];
const definitions = [
  [
    "u1",
    "Salam pertama",
    "Mulai percakapan kecil.",
    [
      ["Hello", "Halo", "Hello adalah sapaan yang bisa dipakai kapan saja."],
      ["I am Rani", "Saya Rani", "I am dipakai untuk memperkenalkan diri."],
      ["Good morning", "Selamat pagi", "Morning berarti pagi."],
      ["Thank you", "Terima kasih", "Thank you dipakai untuk berterima kasih."],
      ["My name is Rani", "Nama saya Rani", "My name is berarti nama saya."],
      [
        "Good night",
        "Selamat tidur",
        "Good night biasa dipakai saat berpisah malam atau sebelum tidur.",
      ],
    ],
  ],
  [
    "u1",
    "Aku dan kamu",
    "Kenali orang di sekitarmu.",
    [
      ["A friend", "Seorang teman", "Friend berarti teman."],
      ["You are my friend", "Kamu teman saya", "You are berarti kamu adalah."],
      [
        "I am happy",
        "Saya bahagia",
        "I am happy menyatakan perasaan bahagia.",
        ["I'm happy"],
      ],
      ["A teacher", "Seorang guru", "Teacher adalah orang yang mengajar."],
      [
        "She is a student",
        "Dia seorang pelajar perempuan",
        "She dipakai untuk dia perempuan.",
      ],
      [
        "He is kind",
        "Dia baik hati (laki-laki)",
        "He dipakai untuk dia laki-laki.",
        ["He's kind"],
      ],
    ],
  ],
  [
    "u1",
    "Angka kecil",
    "Hitung benda di sekelilingmu.",
    [
      ["One", "Satu", "One berarti satu."],
      [
        "I have two books",
        "Saya punya dua buku",
        "Bentuk jamak book menjadi books.",
      ],
      ["Three", "Tiga", "Three adalah angka tiga."],
      ["Five", "Lima", "Five berarti lima."],
      [
        "I see four cats",
        "Saya melihat empat kucing",
        "See berarti melihat; cats adalah bentuk jamak.",
      ],
      ["Ten", "Sepuluh", "Ten adalah angka sepuluh."],
    ],
  ],
  [
    "u2",
    "Di meja makan",
    "Bicara soal makanan favorit.",
    [
      [
        "An apple",
        "Sebuah apel",
        "Gunakan an sebelum bunyi vokal seperti apple.",
      ],
      [
        "I drink water",
        "Saya minum air",
        "Drink berarti minum dan water berarti air.",
      ],
      ["I like bread", "Saya suka roti", "I like berarti saya suka."],
      [
        "Rice",
        "Nasi",
        "Rice dapat berarti nasi atau beras, tergantung konteks.",
      ],
      ["The soup is hot", "Supnya panas", "Hot bisa berarti panas."],
      ["I eat rice", "Saya makan nasi", "Eat berarti makan."],
    ],
  ],
  [
    "u2",
    "Rumah nyaman",
    "Kenali sudut rumahmu.",
    [
      ["A window", "Sebuah jendela", "Window berarti jendela."],
      [
        "This is my house",
        "Ini rumah saya",
        "This is dipakai untuk menunjuk sesuatu yang dekat.",
      ],
      [
        "Open the door",
        "Buka pintunya",
        "Open berarti buka, door berarti pintu.",
      ],
      ["A chair", "Sebuah kursi", "Chair adalah kursi."],
      [
        "The book is on the table",
        "Bukunya di atas meja",
        "On the table berarti di atas meja.",
      ],
      ["My room is clean", "Kamar saya bersih", "Clean berarti bersih."],
    ],
  ],
  [
    "u2",
    "Rutinitas pagi",
    "Ceritakan kegiatan harian.",
    [
      ["Every day", "Setiap hari", "Every day menyatakan kegiatan harian."],
      [
        "I wake up early",
        "Saya bangun pagi-pagi",
        "Wake up berarti bangun tidur.",
      ],
      ["I read a book", "Saya membaca sebuah buku", "Read berarti membaca."],
      ["Breakfast", "Sarapan", "Breakfast adalah makan pagi."],
      ["I go to school", "Saya pergi ke sekolah", "Go to berarti pergi ke."],
      [
        "I sleep at night",
        "Saya tidur pada malam hari",
        "At night berarti pada malam hari.",
      ],
    ],
  ],
  [
    "u3",
    "Ke mana, ya?",
    "Tanyakan tempat dan arah.",
    [
      ["On the left", "Di sebelah kiri", "Left berarti kiri."],
      [
        "Where is the station",
        "Di mana stasiunnya",
        "Where is dipakai untuk menanyakan lokasi.",
      ],
      ["Turn right", "Belok kanan", "Turn berarti belok, right berarti kanan."],
      ["Near the park", "Dekat taman", "Near berarti dekat."],
      [
        "The shop is near the school",
        "Tokonya dekat sekolah",
        "Near the school berarti dekat sekolah.",
      ],
      [
        "Go straight",
        "Jalan lurus",
        "Go straight adalah petunjuk untuk berjalan lurus.",
      ],
    ],
  ],
  [
    "u3",
    "Di perjalanan",
    "Naik kendaraan dan pergi.",
    [
      ["A ticket", "Sebuah tiket", "Ticket berarti tiket."],
      [
        "I take the bus",
        "Saya naik bus",
        "Take the bus berarti menggunakan bus.",
      ],
      ["The train is late", "Keretanya terlambat", "Late berarti terlambat."],
      ["An airport", "Sebuah bandara", "Airport adalah bandara."],
      ["We go by car", "Kami pergi naik mobil", "By car berarti dengan mobil."],
      [
        "I need a ticket",
        "Saya perlu sebuah tiket",
        "Need berarti membutuhkan.",
      ],
    ],
  ],
  [
    "u3",
    "Singgah di kafe",
    "Pesan sesuatu dengan sopan.",
    [
      [
        "The menu",
        "Daftar menu",
        "Menu berarti daftar pilihan makanan atau minuman.",
      ],
      [
        "I would like some tea",
        "Saya ingin teh",
        "I would like adalah cara memesan dengan sopan.",
      ],
      ["Water please", "Air, tolong", "Please membuat permintaan lebih sopan."],
      ["The bill", "Tagihan", "Bill berarti tagihan."],
      [
        "Can I have the menu",
        "Bolehkah saya minta menunya",
        "Can I have adalah bentuk permintaan yang sopan.",
      ],
      [
        "Thank you very much",
        "Terima kasih banyak",
        "Very much memperkuat ungkapan terima kasih.",
      ],
    ],
  ],
  [
    "u4",
    "Hal favoritmu",
    "Bagikan hal yang kamu sukai.",
    [
      ["Swimming", "Berenang", "Swimming adalah kegiatan berenang."],
      [
        "I like playing basketball",
        "Saya suka bermain basket",
        "Setelah like, kita bisa memakai bentuk playing.",
      ],
      [
        "I love music",
        "Saya suka sekali musik",
        "Love menyatakan rasa suka yang kuat.",
      ],
      ["Reading", "Membaca", "Reading adalah kegiatan membaca."],
      [
        "We play games together",
        "Kami bermain gim bersama",
        "Together berarti bersama.",
      ],
      [
        "My hobby is reading",
        "Hobi saya membaca",
        "My hobby is digunakan untuk menyebut hobi.",
      ],
    ],
  ],
  [
    "u4",
    "Apa kabarmu?",
    "Ungkapkan perasaan sederhana.",
    [
      ["Excited", "Bersemangat", "Excited berarti bersemangat atau antusias."],
      [
        "I feel happy today",
        "Saya merasa bahagia hari ini",
        "Feel berarti merasa, today berarti hari ini.",
      ],
      ["I am tired", "Saya lelah", "Tired berarti lelah.", ["I'm tired"]],
      ["Hungry", "Lapar", "Hungry berarti lapar."],
      [
        "She feels better now",
        "Dia merasa lebih baik sekarang",
        "Better berarti lebih baik, now berarti sekarang.",
      ],
      [
        "Are you okay",
        "Apakah kamu baik-baik saja",
        "Are you okay dipakai untuk menanyakan keadaan seseorang.",
      ],
    ],
  ],
  [
    "u4",
    "Rencana baru",
    "Bicarakan langkah berikutnya.",
    [
      ["Tomorrow", "Besok", "Tomorrow berarti besok."],
      [
        "I want to learn English",
        "Saya ingin belajar bahasa Inggris",
        "Want to digunakan untuk menyatakan keinginan.",
      ],
      [
        "See you tomorrow",
        "Sampai jumpa besok",
        "See you adalah ungkapan perpisahan.",
      ],
      ["Next week", "Minggu depan", "Next week berarti minggu depan."],
      [
        "We will visit the park",
        "Kami akan mengunjungi taman",
        "Will menunjukkan sesuatu yang akan dilakukan.",
      ],
      ["I can do it", "Saya bisa melakukannya", "Can menunjukkan kemampuan."],
    ],
  ],
];
const counts = {};
export const lessons = definitions.map(
  ([unitId, title, description, rows], index) => {
    const no = (counts[unitId] ?? 0) + 1;
    counts[unitId] = no;
    const id = `${unitId}-l${no}`;
    return {
      id,
      unitId,
      title,
      description,
      index,
      number: no,
      questions: rows.map(
        ([english, indonesian, explanation, alternatives = []], i) => {
          const kind = ["choice", "arrange", "text"][i % 3];
          const q = {
            id: `${id}-q${i}`,
            kind,
            source: kind === "choice" ? english : indonesian,
            prompt:
              kind === "choice"
                ? "Pilih arti yang tepat"
                : kind === "arrange"
                  ? "Susun kalimat ini"
                  : "Tulis dalam bahasa Inggris",
            explanation,
            accepted:
              kind === "choice" ? [indonesian] : [english, ...alternatives],
          };
          if (kind === "choice") {
            const distractors = rows
              .filter((r) => r[1] !== indonesian)
              .slice(0, 3)
              .map((r) => r[1]);
            const options = [indonesian, ...distractors];
            q.options = [
              ...options.slice((index + i) % 4),
              ...options.slice(0, (index + i) % 4),
            ];
          }
          if (kind === "arrange") {
            const words = english.split(" ");
            q.tokens = [...words.slice(1).reverse(), words[0]];
          }
          return q;
        },
      ),
    };
  },
);
