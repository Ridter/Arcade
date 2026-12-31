import { useEffect, useRef } from "react";
import { ChessBoard } from "./board.js";

type Props = {
  boardRef: { current: ChessBoard | null };
  onReady: (board: ChessBoard) => void;
};

export default function BoardView({ boardRef, onReady }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const board = new ChessBoard(canvas);
    boardRef.current = board;
    onReadyRef.current(board);
    return () => {
      board.destroy();
      if (boardRef.current === board) boardRef.current = null;
    };
  }, [boardRef]);

  return (
    <div className="board-wrap">
      <canvas id="board" ref={canvasRef} />
    </div>
  );
}
