// This file keeps the list of characters on the board.
// chess.js knows the rules, but not WHICH pawn moved. We need that to animate it.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

export type Piece = {
  id: string; // never changes, so React knows it is the same character
  type: PieceSymbol;
  color: Color;
  square: Square;
  fights: boolean; // true if its latest move captured someone
  diesAfter: number | null; // seconds until it falls, or null if it is alive
};

// How long a sword attack lasts, and when the hit lands (in seconds).
export const ATTACK_TIME = 1.4;
const HIT_TIME = 0.6;
// Stop this far from the enemy before attacking.
export const FIGHT_GAP = 0.9;

// Turns 'a1' into a place in the 3D world: [left/right, near/far].
export function squareToXZ(square: Square): [number, number] {
  return ['abcdefgh'.indexOf(square[0]) - 3.5, 4.5 - Number(square[1])];
}

// Seconds needed to cover a distance. Long trips go faster, so you don't wait.
export function walkTime(distance: number) {
  return Math.min(2.4, 0.4 + distance * 0.45);
}

let gameNumber = 0;

// All 32 characters in their starting places.
export function startPieces(): Piece[] {
  gameNumber += 1;
  return new Chess()
    .board()
    .flat()
    .filter((p) => p !== null)
    .map((p) => ({
      ...p,
      id: `${gameNumber}-${p.square}`,
      fights: false,
      diesAfter: null,
    }));
}

// Returns a new list after a move. The old list is not changed.
export function movePieces(pieces: Piece[], move: Move): Piece[] {
  // Where is the captured piece? En passant is the one odd case:
  // the captured pawn is beside the target square, not on it.
  let victimSquare: string | null = null;
  if (move.isEnPassant()) victimSquare = move.to[0] + move.from[1];
  else if (move.captured) victimSquare = move.to;

  // In castling the rook moves too.
  const rank = move.from[1];
  let rookFrom: string | null = null;
  let rookTo: string | null = null;
  if (move.isKingsideCastle()) [rookFrom, rookTo] = ['h' + rank, 'f' + rank];
  if (move.isQueensideCastle()) [rookFrom, rookTo] = ['a' + rank, 'd' + rank];

  const [x1, z1] = squareToXZ(move.from);
  const [x2, z2] = squareToXZ(move.to);
  const distance = Math.hypot(x2 - x1, z2 - z1);

  return pieces
    .filter((p) => p.diesAfter === null) // remove whoever fell last time
    .map((p) => {
      if (p.square === move.from) {
        return {
          ...p,
          square: move.to,
          type: move.promotion ?? p.type,
          fights: victimSquare !== null,
        };
      }
      if (p.square === victimSquare) {
        return { ...p, diesAfter: walkTime(distance - FIGHT_GAP) + HIT_TIME };
      }
      if (p.square === rookFrom) {
        return { ...p, square: rookTo as Square, fights: false };
      }
      return p;
    });
}
