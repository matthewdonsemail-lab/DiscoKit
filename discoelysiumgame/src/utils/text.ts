// "Ann, Bob, Cy +2": the first three names, then how many more.
export const peopleList = (people: readonly string[]): string =>
  people.length > 3 ? `${people.slice(0, 3).join(', ')} +${people.length - 3}` : people.join(', ');
