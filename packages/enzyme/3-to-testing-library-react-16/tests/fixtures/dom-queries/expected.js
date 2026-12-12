import React from 'react';
import { render as rtlRender } from "@testing-library/react";
it('reads the DOM', () => {
  const wrapper = rtlRender(<Panel />);
  expect(wrapper.container.querySelectorAll("button.primary").length).toBe(2);
  expect((wrapper.container.querySelector("[data-testid=\"main\"]") !== null)).toBe(true);
  expect(((matches = wrapper.container.querySelectorAll("#heading")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "#heading"); return (element.textContent ?? ""); })()).toBe('Hello');
  expect((wrapper.container.textContent ?? "")).toContain('Hello');
});
