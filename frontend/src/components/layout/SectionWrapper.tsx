import React from "react";

interface SectionWrapperProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  ref?: React.Ref<HTMLElement>;
  id?: string;
  className?: string;
  /** @deprecated No longer used; preserved for backwards compat */
  delay?: number;
}

export default function SectionWrapper({
  children,
  id,
  className = "",
  delay: _delay, // consumed so it doesn't reach the DOM
  ...rest
}: SectionWrapperProps) {
  return (
    <section id={id} className={`${className}`} {...rest}>
      {children}
    </section>
  );
}
