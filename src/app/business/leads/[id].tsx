import { web as onWeb } from '../../../brand/theme';
import { Thread as KitThread } from '../../../exp/work';
import Old from '../../inbox/[id]';

export default onWeb ? KitThread : Old;
