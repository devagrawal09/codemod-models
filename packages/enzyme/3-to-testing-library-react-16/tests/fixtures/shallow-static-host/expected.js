import { render as rtlRender } from "@testing-library/react";
it('counts static DOM', () => {
  const wrapper = rtlRender(<div><p className="main">Hi</p><p>Bye</p></div>);
  expect(wrapper.container.querySelectorAll("p").length).toBe(2);
  expect(((matches = wrapper.container.querySelectorAll("p.main")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "p.main"); return (element.textContent ?? ""); })()).toBe('Hi');
});
