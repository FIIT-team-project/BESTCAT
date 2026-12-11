# Collection permissions

Administrators assign one or more roles on each **Users** record. Give the same account both
**Exhibitor** and **Steward** when someone participates in both capacities. New users start with
an empty role list.

Exhibitors can open **My Entries**. Judges, stewards, and chief stewards can open **My Events**.
These sections are available before cats or events are assigned. The server checks the relevant
ownership or assignment before returning a record or performing an action. Removing a role
revokes its permissions even if the relationships still exist.

| Collection        | Public            | Exhibitor                                            | Assigned judge                                      | Assigned steward                                    | Chief steward                                                       | Administrator                                 |
| ----------------- | ----------------- | ---------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------- |
| Admins            | None              | None                                                 | None                                                | None                                                | None                                                                | Manage all                                    |
| Users             | None              | Read own account and judges' names for owned entries | Read own account and staff names in assigned events | Read own account and staff names in assigned events | Read own account and staff names in the assigned show               | Manage accounts and assign roles              |
| Shows             | Public views only | Show information needed by the UI                    | Show information needed by the UI                   | Show information needed by the UI                   | Manage assigned show, except delete, chief steward and active state | Manage all, including creation and activation |
| Events            | Public views only | Read events containing owned cats                    | Read assigned events                                | Read assigned events                                | Manage events in assigned show                                      | Manage all                                    |
| Cats              | Public views only | Read owned cats                                      | Read cats in assigned events, limited to UI fields  | Read cats in assigned events, limited to UI fields  | Manage all                                                          | Manage all                                    |
| Cat event entries | Public views only | Read owned cats' entries and results                 | Read assigned entries, manage queue and rate        | Read assigned entries and manage queue              | Manage entries and queues and read ratings in the assigned show     | Manage all                                    |

Signed-in users can reset their passwords. Administrators use the admin console. Chief stewards use
a regular user account and see the staff event list for their assigned show. Collection
REST endpoints remain restricted to administrators, except for authentication and session endpoints.
GraphQL remains disabled.

Chief stewards' cat management applies to the single show the app operates. Chief steward
collection writes are available through the Local API. The frontend event list opens queues only
for users with the corresponding judge or steward role and assignment.

The public schedule shows the active show's event names, dates, times and statuses. The calling
board shows ongoing events and, for table events, the catalog number of the called cat and up to
three upcoming cats. Public server queries select only the fields needed for these views.

Judges and stewards may call a registered, waiting or absent cat, mark a called cat absent, or
return a called or absent cat to waiting. In the staff workflow, rating requires the judge role and
the event's judge assignment, and the entry must be called, exhibited or already rated.
Administrators can manage records directly. The frontend actions also enforce workflow transitions.

Payload's Local API bypasses access checks by default. User-facing operations must pass the user and
`overrideAccess: false`. Privileged public display and system queries must select only the fields
they need.
