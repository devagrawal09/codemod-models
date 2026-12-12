import { render as rtlRender } from "@testing-library/react";
it('one', () => {
  const wrapper = rtlRender(<Item />);
  expect(wrapper.container.querySelectorAll("p").length).toBe(1);
});
it('two', () => {
  const wrapper = rtlRender(<Item />);
  expect((wrapper.container.querySelector("p") !== null)).toBe(true);
});
