const MIN_AGE = 13;
const OLDEST = 100;

const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString(undefined, { month: "long" })
);
const two = (n: number) => String(n).padStart(2, "0");

type Props = {
  /** YYYY-MM-DD. Parts not picked yet are left blank, as in "1995--04". */
  value: string;
  onChange: (value: string) => void;
  selectClassName: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/** Day, month and year as three lists: quicker than paging a calendar back 30 years. */
export default function BirthDateSelect({ value, onChange, selectClassName, disabled, invalid, describedBy }: Props) {
  const [year = "", month = "", day = ""] = value.split("-");
  const thisYear = new Date().getFullYear();
  // Until a year is picked, allow 29 February.
  const daysInMonth = month ? new Date(Number(year) || 2000, Number(month), 0).getDate() : 31;

  const change = (next: { day?: string; month?: string; year?: string }) => {
    const d = { day, month, year, ...next };
    const max = d.month ? new Date(Number(d.year) || 2000, Number(d.month), 0).getDate() : 31;
    if (Number(d.day) > max) d.day = "";
    onChange(d.year || d.month || d.day ? `${d.year}-${d.month}-${d.day}` : "");
  };

  const shared = {
    disabled,
    // Once started, the form asks for the rest.
    required: Boolean(value),
    className: `min-w-0 !pl-3 !pr-1 ${selectClassName}`,
    "aria-invalid": invalid,
    "aria-describedby": describedBy,
  };

  return (
    <div role="group" aria-label="Date of birth" className="grid grid-cols-[1.2fr_1.7fr_1.35fr] gap-2">
      <select {...shared} aria-label="Day" value={day} onChange={(e) => change({ day: e.target.value })}>
        <option value="">Day</option>
        {Array.from({ length: daysInMonth }, (_, i) => (
          <option key={i} value={two(i + 1)}>
            {i + 1}
          </option>
        ))}
      </select>
      <select {...shared} aria-label="Month" value={month} onChange={(e) => change({ month: e.target.value })}>
        <option value="">Month</option>
        {months.map((name, i) => (
          <option key={name} value={two(i + 1)}>
            {name}
          </option>
        ))}
      </select>
      <select {...shared} aria-label="Year" value={year} onChange={(e) => change({ year: e.target.value })}>
        <option value="">Year</option>
        {Array.from({ length: OLDEST - MIN_AGE + 1 }, (_, i) => String(thisYear - MIN_AGE - i)).map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
