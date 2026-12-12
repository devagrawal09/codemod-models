import React from 'react';
import { render as rtlRender } from "@testing-library/react";

it('greets', () => {
  const wrapper = rtlRender(<h1 className="title">Hello</h1>);
  expect(((matches = wrapper.container.querySelectorAll("h1.title")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "h1.title"); return (element.textContent ?? ""); })()).toBe('Hello');
  expect(wrapper.container.querySelectorAll("h1").length).toBe(1);
});
