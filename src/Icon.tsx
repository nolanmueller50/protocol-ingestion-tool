const PATHS = {
  plant: 'M12 21v-9M12 12c0-4-3-6-8-6 0 4 3 6 8 6ZM12 10c0-3 3-5.5 8-5.5 0 4-3 6-8 6',
  spray: 'M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3Z',
  collect: 'M8 5H5.5v15.5h13V5H16M8 3.5h8v4H8zM9 12h6M9 16h4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
}
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

export const Progress = ({ done, total }: { done: number; total: number }) => (
  <span className="progress"><progress value={done} max={total || 1} aria-label={`${done} of ${total} finished`} /><span>{done}/{total}</span></span>
)
