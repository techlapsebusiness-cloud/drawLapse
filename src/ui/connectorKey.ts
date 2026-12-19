import { armConnect, cancelConnect, connectPhase, startConnect } from "../canvas/connectMode";
import { diagramSelection } from "../canvas/diagramSel";

/** Same action as the rail Connector button. */
export function toggleConnector(): void {
  if (connectPhase()) {
    cancelConnect();
    return;
  }
  const sel = diagramSelection();
  if (sel.nodes.length === 1 && !sel.edge) startConnect(sel.nodes[0]!);
  else armConnect();
}
