/**
 * Splits CSV text into rows of cells in one pass over the characters.
 * Quotes are tracked across lines, so a quoted cell can hold separators,
 * escaped quotes ("") and newlines. Blank rows are removed.
 * Strict mode rejects malformed quotes before an import can shift columns.
 */
export function splitCsvRows(
    csv: string,
    separator: string,
    strict = false,
): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let in_quotes = false;
    const endRow = () => {
        row.push(cell);
        if (row.length > 1 || row[0].trim() !== '') rows.push(row);
        row = [];
        cell = '';
    };

    // `i` only moves forward, so the loop ends after `csv.length` steps
    for (let i = 0; i < csv.length; i++) {
        const char = csv[i];
        if (in_quotes) {
            if (char !== '"') {
                cell += char;
            } else if (csv[i + 1] === '"') {
                cell += '"';
                i++;
            } else {
                in_quotes = false;
                if (
                    strict &&
                    i + 1 < csv.length &&
                    !csv.startsWith(separator, i + 1) &&
                    csv[i + 1] !== '\n' &&
                    !csv.startsWith('\r\n', i + 1)
                ) {
                    throw new Error('Unexpected text after a closing quote.');
                }
            }
        } else if (char === '"') {
            if (strict && cell) throw new Error('Unexpected quote in a cell.');
            in_quotes = true;
        } else if (separator && csv.startsWith(separator, i)) {
            row.push(cell);
            cell = '';
            i += separator.length - 1;
        } else if (char === '\n') {
            endRow();
        } else if (char === '\r' && csv[i + 1] === '\n') {
            endRow();
            i++;
        } else {
            cell += char;
        }
    }
    if (strict && in_quotes) throw new Error('A closing quote is missing.');
    endRow();

    return rows;
}

/**
 * Converts an array of JSON objects into a CSV string.
 *
 * @param data - The JSON array to convert.
 * @param use_keys - Columns to output, in order. When empty, uses the union
 * of keys across all rows, in first-seen order.
 * @param separator - The optional field separator (comma by default).
 * @returns A string in CSV format.
 */
export function jsonToCsv<T extends Record<string, unknown>>(
    data: T[],
    use_keys: string[] = [],
    separator = ',',
): string {
    if (!data.length) return '';

    const headers = use_keys.length
        ? use_keys
        : [...new Set(data.flatMap((item) => Object.keys(item)))];
    const headerRow = headers.join(separator);

    const rows = data.map((item) => {
        return headers
            .map((header) => {
                let cell = item[header];

                // If the cell is an object or array, convert it to a JSON string.
                if (cell && typeof cell === 'object') {
                    cell = JSON.stringify(cell);
                }

                // Convert undefined or null to empty string; otherwise, to string
                const cellStr = cell == null ? '' : String(cell);

                // If the cell contains the separator, quotes, or new lines, wrap it in quotes.
                if (
                    cellStr.includes(separator) ||
                    cellStr.includes('"') ||
                    cellStr.includes('\n') ||
                    cellStr.includes('\r')
                ) {
                    // Escape quotes
                    const escaped = cellStr.replace(/"/g, '""');
                    return `"${escaped}"`;
                }

                return cellStr;
            })
            .join(separator);
    });

    return [headerRow, ...rows].join('\n');
}

/**
 * Convert byte values into a display string, e.g. `1.50 KB`
 * @param bytes Number of bytes
 * @param si Use powers of 1000, not 1024
 */
export function humanReadableByteCount(bytes: number, si = false) {
    const unit = si ? 1000 : 1024;
    if (bytes < unit) return bytes + (si ? ' iB' : ' B');
    const exp = Math.floor(Math.log(bytes) / Math.log(unit));
    const pre = (si ? 'kMGTPE' : 'KMGTPE').charAt(exp - 1) + (si ? 'iB' : 'B');
    return (bytes / Math.pow(unit, exp)).toFixed(2) + ' ' + pre;
}
