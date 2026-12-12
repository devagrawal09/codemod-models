import { render as rtlRender } from "@testing-library/react";
import { Widget } from './Widget';
it('one', () => {
  const wrapper = rtlRender(<Widget />);
  expect(((matches = wrapper.container.querySelectorAll("strong")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "strong"); return (element.textContent ?? ""); })()).toBe('Hello');
});
