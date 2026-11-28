/** Che bớt tên khách hàng: "Nguyễn Văn An" -> "N***** V** A*" */
export function maskName(name: string | null | undefined): string {
    if (!name) {
        return '';
    }
    return name
        .trim()
        .split(/\s+/)
        .map(word => {
            const chars = Array.from(word);
            return chars[0] + '*'.repeat(Math.max(chars.length - 1, 1));
        })
        .join(' ');
}

/** Che số điện thoại, giữ 3 số đầu và 3 số cuối: "0987654321" -> "098****321" */
export function maskPhone(phone: string | null | undefined): string {
    if (!phone) {
        return '';
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length <= 6) {
        return '*'.repeat(digits.length);
    }
    return digits.slice(0, 3) + '*'.repeat(digits.length - 6) + digits.slice(-3);
}
