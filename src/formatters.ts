export function formatOrdinalPlace(position: number) {
  const lastTwoDigits = position % 100
  const suffix =
    lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? 'th'
      : position % 10 === 1
        ? 'st'
        : position % 10 === 2
          ? 'nd'
          : position % 10 === 3
            ? 'rd'
            : 'th'
  return `${position}${suffix}`
}
