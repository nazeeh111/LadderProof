# Admitted model and exact extrema

The circuit is an unloaded static voltage-mode R-2R topology. With n bits there are n unknown ladder node voltages. Branch B_i connects node i to an ideal digital boundary at either zero volts or Vref. B0 is the most significant bit and node0 is the output. Series S_i joins node i to node i+1. Termination T joins the final node to ground. Values may differ from their ideal R/2R ratios; every component must remain a positive finite resistor. Switching changes the fixed boundary voltages, not resistor incidence or the reduced conductance matrix.

Every component has an independent closed resistance interval and an admitted nominal value. This is a Cartesian set of allowed combinations, not an assertion of probabilistic independence. Equal min/max endpoints describe a fixed resistor. The reference voltage is fixed and positive. No output load, nonlinear component, switch resistance, dynamic state or temperature function is included.

## Why checking corners is complete here

The reduced nodal matrix A is positive definite at every allowed assignment: its quadratic form is a sum of positive conductance-weighted squared node differences plus squared terms at edges reaching fixed-voltage boundaries. Every ladder node reaches such a boundary, so only the zero vector makes the form vanish.

Fix all resistors except one and vary its conductance from an admitted baseline g0 by t. Its reduced incidence vector v gives A(t)=A0+t vvᵀ. If it touches a boundary, the injection changes as q(t)=q0+t h v; for an internal edge h=0. Define x0=A0⁻¹q0, z=A0⁻¹v and α=vᵀz. Direct substitution yields

    x(t) = x0 + t/(1+tα) · z(h−vᵀx0).

Positive definiteness makes 1+tα positive. For a fixed linear voltage observable cᵀx, its derivative is

    (cᵀz)(h−vᵀx0)/(1+tα)².

The sign is constant with the other coordinates fixed, or zero. Resistance is the reciprocal of conductance, so its endpoint property also holds. A continuous observable attains extrema on the compact positive resistance box. Move each coordinate of a maximizing assignment to an endpoint that does not decrease the value; after all coordinates the result is a corner with the same maximum. Repeat for minima. Sensitivity signs may depend on the other components, so choosing endpoints from a single nominal sensitivity calculation is insufficient.

For adjacent codes, the same A and resistor assignment produce x_next−x_previous=A⁻¹(q_next−q_previous). This is another linear voltage observable. Enumerating every corner for this same-assignment difference is complete. Subtracting separately optimized code voltages is not generally an attained transition.

A nonnegative complete minimum step establishes nondecreasing static behavior for every admitted assignment. A zero minimum does not establish strict increase. A negative attained witness establishes that a static decrease is possible in the box. Neither outcome certifies a physical device.

## Boundaries of the argument

Sharing an uncertain variable across several resistors changes the coordinate update and can introduce interior extrema. Changing the matrix between compared states has the same problem. Power is not a fixed linear voltage observable. The application therefore does not apply this theorem to correlated values, changing topology, code-dependent nonideal switches, nonlinear components or resistor power. Gaussian sampling and yield estimation are different questions.

Worst-case enumeration is exponential in uncertain components. Limits are visible and enforced; larger ladders do not fall back to incomplete sampling under the same certificate label.

## Two exact evaluations of one corner

The nodal matrix is tridiagonal. Scale every conductance by the least common
multiple of the resistance numerators, giving integer conductances. This multiplies
both sides of the nodal equations by the same positive constant.

Let `b[i]` be branch conductance. Define `e[0] = 0`, `e[i+1]` as the
conductance of series resistor S_i and `e[n]` as the grounded termination
conductance. The diagonal is `d[i] = b[i] + e[i] + e[i+1]`. Expansion of
the trailing principal determinants gives

    M[n+1] = 0,  M[n] = 1
    M[i] = d[i] M[i+1] − e[i+1]² M[i+2]
    w[i] = b[i] e[1] … e[i] M[i+1] / M[0]

The empty product for branch 0 equals one. The numerator in the last line
comes from the cofactor for row zero of the inverse, multiplied by the branch
conductance. See [Usmani (1994)](https://doi.org/10.1016/0024-3795(94)90414-6).
Positive definiteness guarantees a positive denominator. When code `c`
increments, all unchanged bits cancel. If bit `j` rises, the step is
`Vref × (w[j] − sum(w[j+1:]))`. Only the number of trailing ones matters.
The producer computes one sample for each carry length at every corner,
then puts its bounds and masks on each corresponding transition.

The verifier instead scales **resistances** to integers and combines sources
from the right. At the final branch B and termination T the equivalent
resistance is BT/(B+T), and the coefficient of the final input is T/(B+T).
Given the reduced right-hand resistance N/D and vector of input weights W/D,
a series resistor S gives P = SD + N. Combining with a branch B yields

    N′ = B P,  D′ = B D + P,  W′ = (P, B W).

The verifier sums the enabled source contributions directly for every code and
differences every consecutive pair. Each implementation compares integer ratios
by cross multiplication and applies the fixed positive reference to the winners.
Both visit masks in ascending order and update only on strict improvements.

## Eliminating a catalog choice

A requirement on **every** adjacent step can be disproved by **one** step.
After a complete search of a candidate finds a violation, remember its transition
and whether each part is at its upper or lower endpoint. For the next candidate
use those directions with the **new** endpoints. Fixed parts always take their
only value. This constructs an admitted assignment even if the number of
uncertain parts changes.

Compute the step by nodal weights and independently by subtracting two Thevenin
outputs. Disagreement aborts the search. Agreement on a value strictly below
the threshold rejects the candidate. Equality or a higher value proves nothing
about the remaining corners. A candidate may be accepted only after two complete
passes validate the certificate. Search stops without a conclusion if its
budget cannot cover the next necessary check.

This shortcut assumes neither that major carry is always worst nor that
sensitivity signs persist as tolerances change. A poor guess costs two extra
corner solves. The worst case is still exponential.
