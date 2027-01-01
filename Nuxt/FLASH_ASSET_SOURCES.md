# Flash UI asset recovery sources

This manifest records same-name binary assets copied from other public DDTank repositories because the exact referenced files were absent from this checkout.

| Destination | Source repository and path | Source blob SHA | Compatibility status |
|---|---|---|---|
| `ui/spain/swf/loading.swf` | `SkelletonX/DDTank4.1:Web/Flash/ui/spain/swf/loading.swf` | `f042f02706295a46c9d46fe88f0f5c39d304023e` | Same DDTank 4.1 repository family; binary/module compatibility still requires runtime validation. |
| `ui/spain/swf/gameiii.swf` | `tohru48/DDT-6600:WebSimple/Flash_6600_v040/ui/turkey/swf/gameiii.swf` | `e02b611bff854b62eeefde5dc063eb59467c9ef0` | Same-name 6600-era module; language/version equivalence is not yet proven. |
| `ui/spain/swf/lottery.swf` | `tohru48/DDT-6600:WebSimple/Flash_6600_v040/ui/turkey/swf/lottery.swf` | `9c96bf535d600e1185d5598de71801b5da1131bf` | Same-name 6600-era module; language/version equivalence is not yet proven. |

The asset staging script also resolves missing `ui/{language}/swf/{name}.swf` references by copying an exact-basename SWF from this repository into the requested runtime path. It prefers the existing Vietnamese module directory; if that has no match, it accepts only one unambiguous same-name SWF elsewhere in the repository. Existing exact-path files are never overwritten.

`inviteFriends.swf` remains unresolved. Searches found XML references but no same-name binary in the inspected DDTank repositories. No unrelated SWF is substituted.
