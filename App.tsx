// useState: remembers values between redraws. useMemo: avoids repeating work.
import { useMemo, useState } from 'react';
// Pressable = anything tappable. View = a box. Text = all visible text.
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
// Chess = the rules engine. Square = a type that only allows 'a1' to 'h8'.
import { Chess, type Square } from 'chess.js';
// Our own component, from the file next to this one.
import Board3D from './Board3D';
import { movePieces, startPieces } from './pieces';

// A component is a function that returns what to show on screen.
export default function App() {
  // FEN is one line of text describing the whole position.
  // Calling setFen(...) changes it and makes React redraw.
  const [fen, setFen] = useState(() => new Chess().fen());

  // The list of characters on the board.
  const [pieces, setPieces] = useState(startPieces);

  // The square you tapped first, or null if nothing is selected.
  const [selected, setSelected] = useState<Square | null>(null);

  // Rebuild the game object only when the position changes.
  const game = useMemo(() => new Chess(fen), [fen]);

  // The squares the selected piece may legally move to.
  const targets = selected
    ? game.moves({ square: selected, verbose: true }).map((move) => move.to)
    : [];

  // The width of the phone screen.
  const { width } = useWindowDimensions();

  // Runs every time a square is tapped.
  function handlePress(square: Square) {
    // Second tap, on a legal square: make the move.
    if (selected && targets.includes(square)) {
      const next = new Chess(fen); // copy the game; never edit state directly
      const move = next.move({ from: selected, to: square, promotion: 'q' }); // pawn becomes queen
      setPieces(movePieces(pieces, move)); // tell the characters
      setFen(next.fen()); // save the new position
      setSelected(null);  // clear the selection
      return;
    }
    // Otherwise: select the piece if it belongs to the player whose turn it is.
    const piece = game.get(square);
    setSelected(piece && piece.color === game.turn() ? square : null);
  }

  // Work out the message above the board.
  const player = game.turn() === 'w' ? 'White' : 'Black';
  let status = `${player} to move`;
  if (game.isCheckmate()) status = `Checkmate! ${player} loses`;
  else if (game.isDraw()) status = 'Draw';
  else if (game.inCheck()) status = `${player} is in check`;

  // JSX: describes the screen. Curly braces { } insert JavaScript values.
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <Text style={styles.status}>{status}</Text>

      <View style={{ width, height: width * 1.35 }}>
        <Board3D
          pieces={pieces}
          selected={selected}
          targets={targets}
          onSquarePress={handlePress}
        />
      </View>

      <Pressable
        style={styles.button}
        onPress={() => {
          setFen(new Chess().fen());
          setPieces(startPieces());
          setSelected(null);
        }}
      >
        <Text style={styles.buttonText}>Start again</Text>
      </Pressable>
    </View>
  );
}

// Styles look like CSS, but are JavaScript objects.
const styles = StyleSheet.create({
  // flex: 1 = fill the screen; the next two lines centre the content.
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1F1814',
  },
  status: { color: '#F5E9D6', fontSize: 22, marginBottom: 20 },
  button: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 8,
    backgroundColor: '#D9A93A',
  },
  buttonText: { color: '#1F1814', fontSize: 16, fontWeight: '600' },
});
