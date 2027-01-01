import { Btn, Empty, Page, Row, Wrap } from '../ui/kit';
export default function NotFound() { return <Page><Wrap><Empty title="This door doesn’t open" text="The page may have moved, or the link has a typo."><Row><Btn to="/">Go home</Btn><Btn kind="line" to="/find">Find vendors</Btn></Row></Empty></Wrap></Page>; }
