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
    { id: 'l1-room-101-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: -1.35, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: -0.54 }, face: -2.995 },
    { id: 'l1-room-101-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: -1.35, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: -0.54 }, face: -2.995 },
    { id: 'l1-room-101-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 0.8, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: -0.01 }, face: -0.147 },
    { id: 'l1-room-101-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 0.8, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: -0.01 }, face: -0.147 },
  ],
  'l1-room-102': [
    { id: 'l1-room-102-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 1.9, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 2.71 }, face: -2.995 },
    { id: 'l1-room-102-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 1.9, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 2.71 }, face: -2.995 },
    { id: 'l1-room-102-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 4.05, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 3.24 }, face: -0.147 },
    { id: 'l1-room-102-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 4.05, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 3.24 }, face: -0.147 },
  ],
  'l1-room-103': [
    { id: 'l1-room-103-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 5.15, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 5.96 }, face: -2.995 },
    { id: 'l1-room-103-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 5.15, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 5.96 }, face: -2.995 },
    { id: 'l1-room-103-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 7.3, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 6.49 }, face: -0.147 },
    { id: 'l1-room-103-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 7.3, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 6.49 }, face: -0.147 },
  ],
  'l1-room-104': [
    { id: 'l1-room-104-bed-1', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 5.95, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 6.76 }, face: 2.995 },
    { id: 'l1-room-104-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 5.95, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 6.76 }, face: 2.995 },
    { id: 'l1-room-104-bed-3', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 8.1, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 7.29 }, face: 0.147 },
    { id: 'l1-room-104-bed-4', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 8.1, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 7.29 }, face: 0.147 },
  ],
  'l1-room-105': [
    { id: 'l1-room-105-bed-1', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 2.7, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 3.51 }, face: 2.995 },
    { id: 'l1-room-105-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 2.7, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 3.51 }, face: 2.995 },
    { id: 'l1-room-105-bed-3', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 4.85, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 4.04 }, face: 0.147 },
    { id: 'l1-room-105-bed-4', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 4.85, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 4.04 }, face: 0.147 },
  ],
  'l1-room-106': [
    { id: 'l1-room-106-bed-1', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: -0.55, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 0.26 }, face: 2.995 },
    { id: 'l1-room-106-bed-2', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: -0.55, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 0.26 }, face: 2.995 },
    { id: 'l1-room-106-bed-3', kind: 'bed', pose: 'lie', seat: { x: 3.99, z: 1.6, y: 0.55, rotY: -1.571 }, approach: { x: 3.87, z: 0.79 }, face: 0.147 },
    { id: 'l1-room-106-bed-4', kind: 'bed', pose: 'lie', seat: { x: 6.06, z: 1.6, y: 0.55, rotY: -1.571 }, approach: { x: 5.94, z: 0.79 }, face: 0.147 },
  ],
  'l1-teacher': [
    { id: 'l1-teacher-bed-1', kind: 'bed', pose: 'lie', seat: { x: -5.16, z: -4.29, y: 0.55, rotY: 1.571 }, approach: { x: -5.04, z: -3.49 }, face: -2.993 },
    { id: 'l1-teacher-chair-2', kind: 'chair', pose: 'sit', seat: { x: -6.19, z: -3.35, y: 0.45, rotY: -1.571 }, approach: { x: -6.19, z: -2.73 }, face: 3.142 },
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
    { id: 'l2-room-101-bed-1', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 2.75, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 3.56 }, face: -2.995 },
    { id: 'l2-room-101-bed-2', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 2.75, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 3.56 }, face: -2.995 },
    { id: 'l2-room-101-bed-3', kind: 'bed', pose: 'lie', seat: { x: -6.06, z: 4.9, y: 0.55, rotY: 1.571 }, approach: { x: -5.94, z: 4.09 }, face: -0.147 },
    { id: 'l2-room-101-bed-4', kind: 'bed', pose: 'lie', seat: { x: -3.99, z: 4.9, y: 0.55, rotY: 1.571 }, approach: { x: -3.87, z: 4.09 }, face: -0.147 },
  ],
  'l2-study': [
    { id: 'l2-study-chair-1', kind: 'chair', pose: 'sit', seat: { x: -6.04, z: -4.62, y: 0.42, rotY: 0 }, approach: { x: -5.54, z: -3.82 }, face: -2.583 },
    { id: 'l2-study-chair-2', kind: 'chair', pose: 'sit', seat: { x: -4.89, z: -4.62, y: 0.42, rotY: 0 }, approach: { x: -4.89, z: -4 }, face: 3.142 },
    { id: 'l2-study-chair-3', kind: 'chair', pose: 'sit', seat: { x: -3.74, z: -4.62, y: 0.42, rotY: 0 }, approach: { x: -3.74, z: -4 }, face: 3.142 },
    { id: 'l2-study-chair-4', kind: 'chair', pose: 'sit', seat: { x: -2.59, z: -4.62, y: 0.42, rotY: 0 }, approach: { x: -3.01, z: -4 }, face: 2.546 },
    { id: 'l2-study-chair-5', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -3.54, y: 0.42, rotY: 1.571 }, approach: { x: -5.5, z: -3.12 }, face: -2.166 },
    { id: 'l2-study-chair-6', kind: 'chair', pose: 'sit', seat: { x: -2.33, z: -3.54, y: 0.42, rotY: -1.571 }, approach: { x: -2.95, z: -3.12 }, face: 2.166 },
    { id: 'l2-study-chair-7', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -2.39, y: 0.42, rotY: 1.571 }, approach: { x: -5.5, z: -2.39 }, face: -1.571 },
    { id: 'l2-study-chair-8', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -1.24, y: 0.42, rotY: 1.571 }, approach: { x: -5.5, z: -1.24 }, face: -1.571 },
    { id: 'l2-study-chair-9', kind: 'chair', pose: 'sit', seat: { x: -6.12, z: -0.09, y: 0.42, rotY: 1.571 }, approach: { x: -5.5, z: -0.09 }, face: -1.571 },
    { id: 'l2-study-chair-10', kind: 'chair', pose: 'sit', seat: { x: -2.33, z: -0.09, y: 0.42, rotY: -1.571 }, approach: { x: -2.95, z: -0.09 }, face: 1.571 },
    { id: 'l2-study-chair-11', kind: 'chair', pose: 'sit', seat: { x: -6.04, z: 1.02, y: 0.42, rotY: 3.142 }, approach: { x: -6.66, z: 1.02 }, face: 1.571 },
    { id: 'l2-study-chair-12', kind: 'chair', pose: 'sit', seat: { x: -4.89, z: 1.02, y: 0.42, rotY: 3.142 }, approach: { x: -4.89, z: 0.4 }, face: 0 },
    { id: 'l2-study-chair-13', kind: 'chair', pose: 'sit', seat: { x: -3.74, z: 1.02, y: 0.42, rotY: 3.142 }, approach: { x: -3.74, z: 0.4 }, face: 0 },
    { id: 'l2-study-chair-14', kind: 'chair', pose: 'sit', seat: { x: -2.59, z: 1.02, y: 0.42, rotY: 3.142 }, approach: { x: -3.21, z: 1.02 }, face: 1.571 },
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
    { x: -0.5, z: -8.6 },
    { x: 0.5, z: -7.7 },
    { x: 0, z: -6.5 },
    { x: -0.5, z: -5.3 },
    { x: 0.5, z: -4.4 },
    { x: 0, z: -3.2 },
    { x: -0.5, z: -2 },
    { x: 0.5, z: -1.1 },
    { x: 0, z: 0.1 },
    { x: -0.5, z: 1.3 },
    { x: 0.5, z: 2.2 },
    { x: 0, z: 3.4 },
  ],
  'level-2-corridor': [
    { x: -0.5, z: -8.6 },
    { x: 0.5, z: -7.7 },
    { x: -0.5, z: -6.8 },
    { x: 0.5, z: -5.9 },
    { x: -0.5, z: -5 },
    { x: 0.5, z: -4.1 },
    { x: -0.5, z: -3.2 },
    { x: 0.5, z: -2.3 },
  ],
});
