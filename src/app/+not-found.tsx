import { web as onWeb } from '../brand/theme';
import { NotFound as KitNotFound } from '../exp/more';
import { Btn, Empty, Page, Row, Wrap } from '../ui/kit';
function NotFound() { return <Page><Wrap><Empty title="We can’t find that page" text="The page may have moved, or the link has a typo."><Row><Btn to="/">Go home</Btn><Btn kind="line" to="/find">Find vendors</Btn></Row></Empty></Wrap></Page>; }

export default onWeb ? KitNotFound : NotFound;
