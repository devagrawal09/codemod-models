"use client";

// next/form on TanStack Router. Written by the Next.js to TanStack Start codemod: a string action
// navigates client-side to the action URL with the form's fields as search params, as Next.js does;
// a function action is a plain React form action.
import type { FormHTMLAttributes, Ref } from "react";
import { useRouter } from "@tanstack/react-router";

// React 19.2's types give onSubmit a SubmitEvent, earlier ones a FormEvent.
type SubmitEvent = Parameters<NonNullable<FormHTMLAttributes<HTMLFormElement>["onSubmit"]>>[0];
type FormAction = string | ((formData: FormData) => void | Promise<void>);

export interface FormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, "action"> {
  action: FormAction;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: false | null;
  ref?: Ref<HTMLFormElement>;
}

export default function Form({ action, replace, scroll, onSubmit, ref, ...given }: FormProps) {
  // next/form's prefetch stops here: a <form> doesn't take it.
  const rest: Omit<typeof given, "prefetch"> = { ...given };
  Reflect.deleteProperty(rest, "prefetch");
  const router = useRouter({ warn: false });
  if (typeof action !== "string") return <form ref={ref} action={action} onSubmit={onSubmit} {...rest} />;
  const handleSubmit = (event: SubmitEvent) => {
    onSubmit?.(event);
    if (event.defaultPrevented || !router) return;
    const submitter = (event.nativeEvent as Event & { submitter?: unknown }).submitter as HTMLButtonElement | HTMLInputElement | null;
    // A submitter with its own formAction or method posts the form the browser's way.
    if (submitter?.hasAttribute("formaction") || submitter?.hasAttribute("formmethod")) return;
    event.preventDefault();
    const url = new URL(action, window.location.href);
    url.search = "";
    for (const [name, value] of new FormData(event.currentTarget, submitter)) {
      if (typeof value === "string") url.searchParams.append(name, value);
    }
    void router.navigate({ href: `${url.pathname}${url.search}${url.hash}`, ...(replace === undefined ? {} : { replace }), resetScroll: scroll ?? true });
  };
  return <form ref={ref} action={action} onSubmit={handleSubmit} {...rest} />;
}
