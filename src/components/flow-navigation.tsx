import type { ReactNode } from "react";

export default function FlowNavigation({ children, step }: {
  children: ReactNode;
  step?: 1 | 2 | 3 | 4;
}) {
  return <div className="flow-navigation">
    {children}
    {step && <div className="step-progress">
      Step {step} of 4
      <span aria-hidden="true">{[1, 2, 3, 4].map(i => <i key={i} data-done={step >= i} />)}</span>
    </div>}
  </div>;
}
