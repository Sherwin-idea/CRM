"use client";

import { startTransition, type FormEvent } from "react";

/**
 * React clears a <form action={...}> after every submit — even when the server says "fix this field".
 * Use BOTH `action={formAction}` and `onSubmit={keepFormValues(formAction)}`:
 *  - once the page has loaded, onSubmit takes over and keeps what you typed if there's an error;
 *  - if someone submits before the page's JavaScript has loaded, `action` still sends the form
 *    securely to the server (never as a web address with the values in it).
 * Forms that should clear on success call form.reset() themselves.
 */
export function keepFormValues(dispatch: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  };
}
