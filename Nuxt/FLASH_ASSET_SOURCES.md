# Flash UI asset recovery sources

This manifest records the selected binary for each recovered XML source path. The rule is: exact path first, then same-basename file in the current repository, then another DDTank repository. External alternatives are recorded separately and are not silently preferred over an in-repository match.

| Destination | Selected source | Source blob SHA | Size | Status |
|---|---|---|---:|---|
| `ui/spain/swf/gameiii.swf` | `KaraChicken/DDTank41@042e3a6be646313ed634e90e06acbbb0638b55bc:Source Flash/FlashSV1/ui/vietnam/swf/gameiii.swf` | `304d5a57789f108c24c266a45e5f177faef97ff3` | 898,405 | Same-name file copied from this repository. Language/build equivalence still requires Ruffle validation. |
| `ui/spain/swf/loading.swf` | `KaraChicken/DDTank41@042e3a6be646313ed634e90e06acbbb0638b55bc:Source Flash/FlashSV1/ui/vietnam/swf/loading.swf` | `31ec3a01488617712b236669aba5a4a2dea0605a` | 268,688 | Same-name file copied from this repository. Language/build equivalence still requires Ruffle validation. |
| `ui/spain/swf/lottery.swf` | `KaraChicken/DDTank41@042e3a6be646313ed634e90e06acbbb0638b55bc:Source Flash/FlashSV1/ui/vietnam/swf/lottery.swf` | `05d043565bbdd0518c7d0488acbaca6950425569` | 2,349,317 | Same-name file copied from this repository. Language/build equivalence still requires Ruffle validation. |

## External alternatives inspected, not selected

- `SkelletonX/DDTank4.1:Web/Flash/ui/spain/swf/loading.swf` (blob `f042f02706295a46c9d46fe88f0f5c39d304023e`, 422,832 bytes).
- `tohru48/DDT-6600:WebSimple/Flash_6600_v040/ui/turkey/swf/gameiii.swf` (blob `e02b611bff854b62eeefde5dc063eb59467c9ef0`, 754,699 bytes).
- `tohru48/DDT-6600:WebSimple/Flash_6600_v040/ui/turkey/swf/lottery.swf` (blob `9c96bf535d600e1185d5598de71801b5da1131bf`, 2,317,343 bytes).

These external files have matching basenames, but current-repository same-name files exist. They are therefore not selected under the user's repository-first rule. The DDT-6600 candidates are a different version family and are not proven compatible.

## Remaining unresolved asset

- `ui/spain/swf/inviteFriends.swf`: no same-name binary found in the current repository or the inspected public DDTank repositories. Search results found matching XML references only. No differently named module is substituted.
