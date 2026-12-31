/** A single chess move. Squares are 0..63 with a8 = 0 and h1 = 63. */
export const NORMAL = 0;
export const DOUBLE_PUSH = 1;
export const EN_PASSANT = 2;
export const CASTLE_KING = 3;
export const CASTLE_QUEEN = 4;

export class Move {
  constructor(from, to, flag = NORMAL, promo = 0) {
    this.from = from;
    this.to = to;
    this.flag = flag;
    this.promo = promo;
  }

  same(o) {
    return !!o && this.from === o.from && this.to === o.to && this.flag === o.flag && this.promo === o.promo;
  }

  toJSON() {
    return [this.from, this.to, this.flag, this.promo];
  }

  static fromJSON(a) {
    return new Move(a[0], a[1], a[2], a[3]);
  }
}
