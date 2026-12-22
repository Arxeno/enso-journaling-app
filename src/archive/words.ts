export const entriesCount = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
export const percent = (fraction: number) => `${Math.floor(fraction * 100)}%`;
