import { Association } from './association.js';

/**
 * One hop of a `@Link` chain such as `@Link().toOne(A).toMany(B)`. Each
 * hop is an {@link Association} of its own, linked to its neighbors by
 * `prior` and `next`.
 */
export class AssociationNode extends Association {
  /** The previous hop in the chain, if this isn't the first. */
  prior?: AssociationNode;
  /** The next hop in the chain, if this isn't the last. */
  next?: AssociationNode;
  /** Extra conditions for this hop, from the `where` argument of `.toOne()` or `.toMany()`. */
  conditions?: any[];

  /** Returns the first hop of the chain. */
  getFirst(): AssociationNode {
    let l: AssociationNode = this;
    while (l.prior) l = l.prior;
    return l;
  }

  /** Returns the last hop of the chain. */
  getLast(): AssociationNode {
    let l: AssociationNode = this;
    while (l.next) l = l.next;
    return l;
  }

  /** Whether this hop, or any later hop in the chain, is a to-many relation. */
  returnsMany(): boolean {
    const n = super.returnsMany();
    if (n) return n;
    return !!(this.next && this.next.returnsMany());
  }
}
