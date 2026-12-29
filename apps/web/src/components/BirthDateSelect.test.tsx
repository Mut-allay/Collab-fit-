import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import BirthDateSelect from "./BirthDateSelect";

function Form() {
  const [value, setValue] = useState("");
  return (
    <>
      <BirthDateSelect value={value} onChange={setValue} selectClassName="" />
      <output>{value}</output>
    </>
  );
}
const pick = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("builds a date in any order and drops a day the month doesn't have", () => {
  render(<Form />);
  pick("Day", "31");
  expect(screen.getByLabelText("Year")).toBeRequired();
  pick("Year", "1995");
  pick("Month", "05");
  expect(screen.getByRole("status")).toHaveTextContent("1995-05-31");
  pick("Month", "02");
  expect(screen.getByLabelText("Day")).toHaveValue("");
  pick("Day", "28");
  expect(screen.getByRole("status")).toHaveTextContent("1995-02-28");
});
