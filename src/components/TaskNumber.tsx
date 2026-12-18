export function TaskNumber({ number }: { number?: number }) {
  return number === undefined ? null : (
    <>
      {" "}
      <span className="task-number">#{number}</span>
    </>
  );
}
