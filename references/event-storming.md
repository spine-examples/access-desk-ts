# Current Event Storming Model

The bounded contexts with their commands, events, rejections, and actors.
Architecture details belong in `references/architecture.md`.

## Identity bounded context

| Owner                  | Trigger (actor/event)                                      | Command                | Event(s)                          | Rejections                                                   |
| ---------------------- | ---------------------------------------------------------- | ---------------------- | --------------------------------- | ------------------------------------------------------------ |
| External Identity (PM) | Gateway                                                    | Link External Identity | External Identity Linking Started | External Identity Already Known                              |
| External Identity (PM) | on External Identity Linking Started                       | Register Person Email  | —                                 | —                                                            |
| Person Email           | External Identity (PM)                                     | Register Person Email  | Person Email Registered           | Person Email Already Registered                              |
| External Identity (PM) | on Person Email Registered                                 | Register Person        | —                                 | —                                                            |
| Person                 | External Identity (PM)                                     | Register Person        | Person Registered                 | —                                                            |
| External Identity (PM) | on Person Registered                                       | Add Sign-In Account    | —                                 | —                                                            |
| External Identity (PM) | on Person Email Already Registered                         | Add Sign-In Account    | —                                 | —                                                            |
| Person                 | External Identity (PM)                                     | Add Sign-In Account    | Sign-In Account Added             | —                                                            |
| External Identity (PM) | on Sign-In Account Added                                   | —                      | External Identity Linked          | —                                                            |
| Membership (PM)        | Member Registration (PM), in the Resources bounded context | Claim Member           | Member Claim Started              | Member Claimed By Other Organization; Member Already Claimed |
| Membership (PM)        | on Member Claim Started                                    | Register Person Email  | —                                 | —                                                            |
| Membership (PM)        | on Person Email Registered                                 | Register Person        | —                                 | —                                                            |
| Membership (PM)        | on Person Registered                                       | Join Organization      | —                                 | —                                                            |
| Membership (PM)        | on Person Email Already Registered                         | Join Organization      | —                                 | —                                                            |
| Person                 | Membership (PM)                                            | Join Organization      | Organization Joined               | —                                                            |
| Membership (PM)        | on Organization Joined                                     | —                      | Member Claimed                    | —                                                            |

## Resources bounded context

### Members and resources

| Owner                      | Trigger (actor/event)                                                           | Command                     | Event(s)                        | Rejections                              |
| -------------------------- | ------------------------------------------------------------------------------- | --------------------------- | ------------------------------- | --------------------------------------- |
| Organization               | Application Administrator                                                       | Create Organization         | Organization Created            | Organization Already Exists             |
| Member Registration (PM)   | Application Administrator, Organization Administrator, Organization Import (PM) | Register Member             | Member Registration Started     | Member Already Registered               |
| Member Registration (PM)   | on Member Registration Started                                                  | Resolve Member              | —                               | —                                       |
| Member Registration (PM)   | Member Registration (PM)                                                        | Resolve Member              | Member Resolved                 | Member Of Other Organization            |
| Member Registration (PM)   | on Member Of Other Organization                                                 | —                           | Member Registration Failed      | —                                       |
| Member Registration (PM)   | on Member Resolved                                                              | Add Member                  | —                               | —                                       |
| Organization               | Member Registration (PM)                                                        | Add Member                  | Member Added                    | Member Already Added                    |
| Member Registration (PM)   | on Member Added `OR` Member Already Added                                       | —                           | Member Registered               | —                                       |
| Resource Registration (PM) | Organization Administrator, Organization Import (PM)                            | Register Resource           | Resource Registration Requested | —                                       |
| Resource Registration (PM) | on Resource Registration Requested                                              | Create Resource             | —                               | —                                       |
| Resource                   | Resource Registration (PM)                                                      | Create Resource             | Resource Created                | Resource Already Exists                 |
| Resource Registration (PM) | on Resource Already Exists                                                      | —                           | Resource Registration Failed    | —                                       |
| Resource Registration (PM) | on Resource Created                                                             | Add Resource                | —                               | —                                       |
| Organization               | Resource Registration (PM)                                                      | Add Resource                | Resource Added                  | Organization Resource Name Already Used |
| Resource Registration (PM) | on Organization Resource Name Already Used                                      | Delete Resource             | —                               | —                                       |
| Resource                   | Resource Registration (PM)                                                      | Delete Resource             | Resource Deleted                | —                                       |
| Resource Registration (PM) | on Resource Added                                                               | —                           | Resource Registered             | —                                       |
| Resource Registration (PM) | on Resource Deleted                                                             | —                           | Resource Registration Failed    | —                                       |
| Resource                   | Resource Manager, Organization Administrator                                    | Open Resource For Requests  | Resource Opened For Requests    | Resource Already Open For Requests      |
| Resource                   | Resource Manager, Organization Administrator                                    | Close Resource For Requests | Resource Closed For Requests    | Resource Already Closed For Requests    |

### Organization import

| Owner                    | Trigger (actor/event)                                                          | Command                                           | Event(s)                                                                                        | Rejections                                                                       |
| ------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Organization Import (PM) | Organization Administrator, with the access Google granted                     | Prepare Organization Import From Google Workspace | Google Workspace Read                                                                           | Organization Already Imported; Organization Reading From Google Workspace Failed |
| Organization Import (PM) | on Google Workspace Read                                                       | Prepare Organization Import                       | —                                                                                               | —                                                                                |
| Organization Import (PM) | the import, once it translated what it read                                    | Prepare Organization Import                       | Organization Import Prepared                                                                    | Organization Already Imported                                                    |
| Organization Import (PM) | Organization Administrator                                                     | Confirm Organization Import                       | Organization Import Confirmed                                                                   | Organization Import Not Prepared; Organization Already Imported                  |
| Organization Import (PM) | on Organization Import Confirmed                                               | Register Member, every one at once                | —                                                                                               | —                                                                                |
| Organization Import (PM) | on Member Registered `OR` Member Already Registered                            | —                                                 | Organization Member Imported, then Organization Members Import Completed after the last         | —                                                                                |
| Organization Import (PM) | on Member Registration Failed                                                  | —                                                 | Organization Member Not Imported, then Organization Members Import Completed after the last     | —                                                                                |
| Organization Import (PM) | on Organization Members Import Completed                                       | Register Resource, every one at once              | —                                                                                               | —                                                                                |
| Organization Import (PM) | on Resource Registered `OR` Resource Registration Failed, as it exists already | —                                                 | Organization Resource Imported, then Organization Resources Import Completed after the last     | —                                                                                |
| Organization Import (PM) | on Resource Registration Failed, as its name is taken                          | —                                                 | Organization Resource Not Imported, then Organization Resources Import Completed after the last | —                                                                                |
| Organization Import (PM) | on Organization Resources Import Completed                                     | —                                                 | Organization Imported                                                                           | —                                                                                |

- Organization Members Import Completed is recorded once every member is
  imported or not imported; only then are the resources registered.
- Organization Resources Import Completed is recorded once every resource is
  imported or not imported, and Organization Imported follows it.
- Preparing again before the confirmation replaces what was prepared.
- Every resource is imported closed for requests.

### Request and approval

| Owner               | Trigger (actor/event)                                                                                          | Command                                      | Event(s)                                    | Rejections                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------- |
| Access Request (PM) | Requester                                                                                                      | Submit Access Request                        | Access Request Submission Started           | Resource Not Open For Requests; Access Level Not Offered; Request Already Pending |
| Access Request (PM) | Requester                                                                                                      | Submit Access Extension Request              | Access Extension Request Submission Started | Resource Not Open For Requests; Request Already Pending                           |
| Access Request (PM) | on Access Request Submission Started                                                                           | Check Requested Access                       | —                                           | —                                                                                 |
| Access Request (PM) | on Access Extension Request Submission Started                                                                 | Check Requested Extension                    | —                                           | —                                                                                 |
| Access Request (PM) | on Requested Access Checked                                                                                    | —                                            | Access Request Submitted                    | —                                                                                 |
| Access Request (PM) | on Requested Extension Checked                                                                                 | —                                            | Access Extension Request Submitted          | —                                                                                 |
| Access Request (PM) | on Requested Duration Too Long `OR` Access Already Held, for a first-time request                              | —                                            | Access Request Submission Failed            | —                                                                                 |
| Access Request (PM) | on Access Grant Not Active `OR` Requested Duration Too Long `OR` Access Already Held, for an extension request | —                                            | Access Extension Request Submission Failed  | —                                                                                 |
| Access Request (PM) | Resource Manager                                                                                               | Approve Access Request                       | Access Request Approval Started             | Request Already Decided; Not An Eligible Manager                                  |
| Access Request (PM) | on Access Request Approval Started                                                                             | Create Access Grant `OR` Extend Access Grant | —                                           | —                                                                                 |
| Access Request (PM) | on Access Grant Created `OR` Access Grant Extended                                                             | —                                            | Access Request Approved                     | —                                                                                 |
| Access Request (PM) | on Access Grant Not Active, at approval                                                                        | —                                            | Access Request Approval Failed              | —                                                                                 |
| Access Request (PM) | Resource Manager                                                                                               | Deny Access Request                          | Access Request Denied                       | Request Already Decided; Not An Eligible Manager                                  |
| Access Request (PM) | Requester                                                                                                      | Cancel Access Request                        | Access Request Canceled                     | Request Already Decided                                                           |

- A requester who is also a manager of the resource may decide the request.

### Access grant

| Owner           | Trigger (actor/event)              | Command                   | Event(s)                    | Rejections                                                                |
| --------------- | ---------------------------------- | ------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| Resource Access | Access Request (PM), at submission | Check Requested Access    | Requested Access Checked    | Requested Duration Too Long; Access Already Held                          |
| Resource Access | Access Request (PM), at submission | Check Requested Extension | Requested Extension Checked | Access Grant Not Active; Requested Duration Too Long; Access Already Held |
| Resource Access | Access Request (PM), at approval   | Create Access Grant       | Access Grant Created        | —                                                                         |
| Resource Access | Access Request (PM), at approval   | Extend Access Grant       | Access Grant Extended       | Access Grant Not Active                                                   |
| Resource Access | Resource Manager                   | Revoke Access Grant       | Access Grant Revoked        | Access Grant Not Active; Not Resource Manager                             |

## Tenants bounded context

| Owner  | Trigger (actor/event)     | Command         | Event(s)          | Rejections                                         |
| ------ | ------------------------- | --------------- | ----------------- | -------------------------------------------------- |
| Tenant | Application Administrator | Register Tenant | Tenant Registered | Tenant Already Registered; Tenant Database Missing |

## Projections

| Projection                 | Receives                                                                                                                                                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| External Identity View     | External Identity Linked                                                                                                                                                                                                                                                             |
| Person View                | Person Registered, Sign-In Account Added, Organization Joined                                                                                                                                                                                                                        |
| Membership View            | Organization Joined                                                                                                                                                                                                                                                                  |
| Organization View          | Organization Created, Member Added, Resource Added                                                                                                                                                                                                                                   |
| Organization Import View   | Organization Import Prepared, Organization Import Confirmed, Organization Member Imported and Not Imported, Organization Resource Imported and Not Imported, Organization Imported                                                                                                   |
| Resource Catalog Item      | Resource Created, Resource Deleted, Resource Opened For Requests, Resource Closed For Requests                                                                                                                                                                                       |
| Access Request View        | Access Request Submitted, Access Extension Request Submitted, Access Request Submission Failed, Access Extension Request Submission Failed, Access Request Approval Started, Access Request Approved, Access Request Approval Failed, Access Request Denied, Access Request Canceled |
| Access Decision Assignment | Access Request Submitted, Access Extension Request Submitted, Access Request Approved, Access Request Approval Failed, Access Request Denied, Access Request Canceled, Access Grant Revoked                                                                                          |
| Access Grant View          | Access Grant Created, Access Grant Extended, Access Grant Revoked                                                                                                                                                                                                                    |
| Audit Entry                | The events of creating the organization, member registration, resource registration, the import, opening and closing resources, requests, and grants                                                                                                                                 |
