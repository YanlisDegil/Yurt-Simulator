/**
 * OTURMA VE YATMA NOKTALARI — **üretilmiş dosya** (`tools/data/build-room-seats.mjs`).
 *
 * Her kayıt bir mobilya parçasına karşılık gelir:
 *   • `seat`     — gövdenin oturduğu/yattığı nokta, yüzey yüksekliği ve yönü,
 *   • `approach` — NPC simülasyonunun yürüdüğü boş yaklaşma noktası,
 *   • `face`     — o noktadan koltuğa bakış açısı.
 *
 * Elle düzenlenmez: `node tools/data/build-room-seats.mjs` yeniden üretir,
 * `--check` bayat dosyayı yakalar, `tests/unit/npc-seating.test.mjs` her kotu
 * gerçek mobilyayla ve çarpışma dünyasıyla doğrular.
 */

export const ROOM_SEATS = Object.freeze({
  'l1-room-101': [
    { id: 'l1-room-101-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 1.217, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 1.967 }, face: -2.983 },
    { id: 'l1-room-101-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 1.217, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 1.967 }, face: -2.983 },
    { id: 'l1-room-101-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 3.45, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 2.7 }, face: -0.159 },
    { id: 'l1-room-101-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 3.45, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 2.7 }, face: -0.159 },
  ],
  'l1-room-102': [
    { id: 'l1-room-102-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 4.55, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 5.3 }, face: -2.983 },
    { id: 'l1-room-102-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 4.55, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 5.3 }, face: -2.983 },
    { id: 'l1-room-102-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 6.783, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 6.033 }, face: -0.159 },
    { id: 'l1-room-102-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 6.783, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 6.033 }, face: -0.159 },
  ],
  'l1-room-103': [
    { id: 'l1-room-103-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 7.883, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 8.633 }, face: -2.983 },
    { id: 'l1-room-103-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 7.883, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 8.633 }, face: -2.983 },
    { id: 'l1-room-103-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 10.117, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 9.367 }, face: -0.159 },
    { id: 'l1-room-103-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 10.117, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 9.367 }, face: -0.159 },
  ],
  'l1-room-104': [
    { id: 'l1-room-104-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 11.217, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 11.967 }, face: -2.983 },
    { id: 'l1-room-104-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 11.217, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 11.967 }, face: -2.983 },
    { id: 'l1-room-104-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 13.35, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 12.6 }, face: -0.159 },
    { id: 'l1-room-104-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 13.35, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 12.6 }, face: -0.159 },
  ],
  'l1-room-105': [
    { id: 'l1-room-105-bed-1', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 4.55, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 5.3 }, face: 2.983 },
    { id: 'l1-room-105-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 4.55, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 5.3 }, face: 2.983 },
    { id: 'l1-room-105-bed-3', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 6.783, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 6.033 }, face: 0.159 },
    { id: 'l1-room-105-bed-4', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 6.783, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 6.033 }, face: 0.159 },
  ],
  'l1-room-106': [
    { id: 'l1-room-106-bed-1', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 7.883, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 8.633 }, face: 2.983 },
    { id: 'l1-room-106-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 7.883, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 8.633 }, face: 2.983 },
    { id: 'l1-room-106-bed-3', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 10.117, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 9.367 }, face: 0.159 },
    { id: 'l1-room-106-bed-4', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 10.117, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 9.367 }, face: 0.159 },
  ],
  'l1-room-107': [
    { id: 'l1-room-107-bed-1', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 11.217, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 11.967 }, face: 2.983 },
    { id: 'l1-room-107-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 11.217, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 11.967 }, face: 2.983 },
    { id: 'l1-room-107-bed-3', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 13.35, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 12.6 }, face: 0.159 },
    { id: 'l1-room-107-bed-4', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 13.35, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 12.6 }, face: 0.159 },
  ],
  'l1-study': [
    { id: 'l1-study-chair-1', kind: 'chair', pose: 'sit', seat: { x: 2.76, z: -6.72, y: 0.42, rotY: 0 }, approach: { x: 2.14, z: -6.72 }, face: 1.571 },
    { id: 'l1-study-chair-2', kind: 'chair', pose: 'sit', seat: { x: 4.26, z: -6.72, y: 0.42, rotY: 0 }, approach: { x: 4.26, z: -6.1 }, face: 3.142 },
    { id: 'l1-study-chair-3', kind: 'chair', pose: 'sit', seat: { x: 2.33, z: -5.64, y: 0.42, rotY: 1.571 }, approach: { x: 2.33, z: -5.02 }, face: 3.142 },
    { id: 'l1-study-chair-4', kind: 'chair', pose: 'sit', seat: { x: 6.12, z: -5.64, y: 0.42, rotY: -1.571 }, approach: { x: 6.12, z: -6.26 }, face: 0 },
    { id: 'l1-study-chair-5', kind: 'chair', pose: 'sit', seat: { x: 6.12, z: -4.14, y: 0.42, rotY: -1.571 }, approach: { x: 6.12, z: -4.76 }, face: 0 },
    { id: 'l1-study-chair-6', kind: 'chair', pose: 'sit', seat: { x: 6.12, z: -2.64, y: 0.42, rotY: -1.571 }, approach: { x: 6.12, z: -3.26 }, face: 0 },
    { id: 'l1-study-chair-7', kind: 'chair', pose: 'sit', seat: { x: 2.33, z: -1.14, y: 0.42, rotY: 1.571 }, approach: { x: 2.33, z: -1.76 }, face: 0 },
    { id: 'l1-study-chair-8', kind: 'chair', pose: 'sit', seat: { x: 6.12, z: -1.14, y: 0.42, rotY: -1.571 }, approach: { x: 6.12, z: -1.76 }, face: 0 },
    { id: 'l1-study-chair-9', kind: 'chair', pose: 'sit', seat: { x: 2.76, z: 0.12, y: 0.42, rotY: 3.142 }, approach: { x: 2.76, z: -0.5 }, face: 0 },
    { id: 'l1-study-chair-10', kind: 'chair', pose: 'sit', seat: { x: 4.26, z: 0.12, y: 0.42, rotY: 3.142 }, approach: { x: 4.26, z: -0.5 }, face: 0 },
  ],
  'l1-teacher': [
    { id: 'l1-teacher-chair-1', kind: 'chair', pose: 'sit', seat: { x: 3.44, z: 2.34, y: 0.45, rotY: 0 }, approach: { x: 3.44, z: 2.96 }, face: 3.142 },
    { id: 'l1-teacher-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.16, z: 2.65, y: 0.55, rotY: -1.571 }, approach: { x: 6.04, z: 1.9 }, face: 0.159 },
  ],
  'l1-tennis': [
    { id: 'l1-tennis-bench-1', kind: 'bench', pose: 'sit', seat: { x: -6.96, z: -1.15, y: 0.46, rotY: 1.571 }, approach: { x: -6.46, z: -1.15 }, face: -1.571 },
  ],
  'l2-g12': [
    { id: 'l2-g12-chair-1', kind: 'chair', pose: 'sit', seat: { x: 4.225, z: -5.99, y: 0.45, rotY: 3.142 }, approach: { x: 3.605, z: -5.99 }, face: 1.571 },
    { id: 'l2-g12-chair-2', kind: 'chair', pose: 'sit', seat: { x: 3.56, z: -4.22, y: 0.42, rotY: 3.142 }, approach: { x: 2.94, z: -4.22 }, face: 1.571 },
    { id: 'l2-g12-chair-3', kind: 'chair', pose: 'sit', seat: { x: 4.76, z: -4.22, y: 0.42, rotY: 3.142 }, approach: { x: 4.14, z: -4.22 }, face: 1.571 },
    { id: 'l2-g12-chair-4', kind: 'chair', pose: 'sit', seat: { x: 5.96, z: -4.22, y: 0.42, rotY: 3.142 }, approach: { x: 5.34, z: -4.22 }, face: 1.571 },
    { id: 'l2-g12-chair-5', kind: 'chair', pose: 'sit', seat: { x: 3.56, z: -2.67, y: 0.42, rotY: 3.142 }, approach: { x: 2.94, z: -2.67 }, face: 1.571 },
    { id: 'l2-g12-chair-6', kind: 'chair', pose: 'sit', seat: { x: 4.76, z: -2.67, y: 0.42, rotY: 3.142 }, approach: { x: 4.14, z: -2.67 }, face: 1.571 },
    { id: 'l2-g12-chair-7', kind: 'chair', pose: 'sit', seat: { x: 5.96, z: -2.67, y: 0.42, rotY: 3.142 }, approach: { x: 5.34, z: -2.67 }, face: 1.571 },
    { id: 'l2-g12-chair-8', kind: 'chair', pose: 'sit', seat: { x: 3.56, z: -1.12, y: 0.42, rotY: 3.142 }, approach: { x: 2.94, z: -1.12 }, face: 1.571 },
    { id: 'l2-g12-chair-9', kind: 'chair', pose: 'sit', seat: { x: 4.76, z: -1.12, y: 0.42, rotY: 3.142 }, approach: { x: 4.14, z: -1.12 }, face: 1.571 },
    { id: 'l2-g12-chair-10', kind: 'chair', pose: 'sit', seat: { x: 5.96, z: -1.12, y: 0.42, rotY: 3.142 }, approach: { x: 5.34, z: -1.12 }, face: 1.571 },
    { id: 'l2-g12-chair-11', kind: 'chair', pose: 'sit', seat: { x: 3.56, z: 0.43, y: 0.42, rotY: 3.142 }, approach: { x: 2.94, z: 0.43 }, face: 1.571 },
    { id: 'l2-g12-chair-12', kind: 'chair', pose: 'sit', seat: { x: 4.76, z: 0.43, y: 0.42, rotY: 3.142 }, approach: { x: 4.14, z: 0.43 }, face: 1.571 },
    { id: 'l2-g12-chair-13', kind: 'chair', pose: 'sit', seat: { x: 5.96, z: 0.43, y: 0.42, rotY: 3.142 }, approach: { x: 5.34, z: 0.43 }, face: 1.571 },
    { id: 'l2-g12-chair-14', kind: 'chair', pose: 'sit', seat: { x: 3.56, z: 1.98, y: 0.42, rotY: 3.142 }, approach: { x: 3.56, z: 2.6 }, face: 3.142 },
    { id: 'l2-g12-chair-15', kind: 'chair', pose: 'sit', seat: { x: 4.76, z: 1.98, y: 0.42, rotY: 3.142 }, approach: { x: 4.76, z: 2.6 }, face: 3.142 },
    { id: 'l2-g12-chair-16', kind: 'chair', pose: 'sit', seat: { x: 5.96, z: 1.98, y: 0.42, rotY: 3.142 }, approach: { x: 5.96, z: 2.6 }, face: 3.142 },
  ],
  'l2-room-101': [
    { id: 'l2-room-101-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 2.75, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 3.5 }, face: -2.983 },
    { id: 'l2-room-101-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 2.75, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 3.5 }, face: -2.983 },
    { id: 'l2-room-101-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 4.983, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 4.233 }, face: -0.159 },
    { id: 'l2-room-101-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 4.983, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 4.233 }, face: -0.159 },
  ],
  'l2-study': [
    { id: 'l2-study-chair-1', kind: 'chair', pose: 'sit', seat: { x: -5.69, z: -4.62, y: 0.42, rotY: 0 }, approach: { x: -6.31, z: -4.62 }, face: 1.571 },
    { id: 'l2-study-chair-2', kind: 'chair', pose: 'sit', seat: { x: -4.19, z: -4.62, y: 0.42, rotY: 0 }, approach: { x: -4.19, z: -4 }, face: 3.142 },
    { id: 'l2-study-chair-3', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -3.54, y: 0.42, rotY: 1.571 }, approach: { x: -6.12, z: -2.92 }, face: 3.142 },
    { id: 'l2-study-chair-4', kind: 'chair', pose: 'sit', seat: { x: -2.33, z: -3.54, y: 0.42, rotY: -1.571 }, approach: { x: -2.33, z: -4.16 }, face: 0 },
    { id: 'l2-study-chair-5', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -2.04, y: 0.42, rotY: 1.571 }, approach: { x: -6.12, z: -2.66 }, face: 0 },
    { id: 'l2-study-chair-6', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -0.54, y: 0.42, rotY: 1.571 }, approach: { x: -6.12, z: -1.16 }, face: 0 },
    { id: 'l2-study-chair-7', kind: 'chair', pose: 'sit', seat: { x: -5.69, z: 1.02, y: 0.42, rotY: 3.142 }, approach: { x: -5.69, z: 0.4 }, face: 0 },
    { id: 'l2-study-chair-8', kind: 'chair', pose: 'sit', seat: { x: -4.19, z: 1.02, y: 0.42, rotY: 3.142 }, approach: { x: -4.19, z: 0.4 }, face: 0 },
  ],
});

/** Yemekhane sırası: tezgâhın önündeki boş şerit (kahvaltı, ayakta). */
export const DINING_SPOTS = Object.freeze([
  { x: 3, z: -4.6 },
  { x: 4.3, z: -4.6 },
  { x: 3, z: -3.4 },
  { x: 4.3, z: -2.8 },
  { x: 3, z: -2.2 },
  { x: 3, z: -1 },
  { x: 4.3, z: -0.7 },
  { x: 3, z: 0.2 },
  { x: 3, z: 1.4 },
  { x: 4.3, z: 1.7 },
]);

/** Koridor pencere/dinlenme noktaları (mobilyası olmayan boş şerit). */
export const CORRIDOR_SPOTS = Object.freeze({
  'level-1-corridor': [
    { x: 0, z: -8.6 },
    { x: 0.5, z: -7.4 },
    { x: -0.5, z: -6.5 },
    { x: 0.5, z: -5.6 },
    { x: -0.5, z: -4.7 },
    { x: 0, z: -3.5 },
    { x: 0.5, z: -2.3 },
    { x: -0.5, z: -1.4 },
    { x: 0.5, z: -0.5 },
    { x: -0.5, z: 0.4 },
    { x: 0.5, z: 1.3 },
    { x: 0, z: 2.5 },
  ],
  'level-2-corridor': [
    { x: 0, z: -8.6 },
    { x: 0.5, z: -7.4 },
    { x: -0.5, z: -6.5 },
    { x: 0.5, z: -5.6 },
    { x: -0.5, z: -4.7 },
    { x: 0.5, z: -3.8 },
    { x: -0.5, z: -2.9 },
    { x: 0.5, z: -2 },
  ],
});
