// Codes follow the existing prefix-decimal format; compare the suffix without Number rounding.
export const compareNumberedCodes = (
  left: { code: string; id: string },
  right: { code: string; id: string },
): number => {
  const leftNumber = BigInt(left.code.slice(left.code.lastIndexOf('-') + 1))
  const rightNumber = BigInt(right.code.slice(right.code.lastIndexOf('-') + 1))
  return leftNumber < rightNumber
    ? -1
    : leftNumber > rightNumber
      ? 1
      : left.id.localeCompare(right.id)
}
