/// <reference types="powerapps-component-framework" />
import { IInputs, IOutputs } from "./generated/ManifestTypes";

interface UserOption {
    id: string;
    name: string;
    email: string;
}

export class MultiUserControl implements ComponentFramework.StandardControl<IInputs, IOutputs> {

    private _container: HTMLDivElement;
    private _notifyOutputChanged: () => void;
    private _context: ComponentFramework.Context<IInputs>;
    private _selectedUsers = new Map<string, UserOption>();
    private _searchResults: UserOption[] = [];
    private _searchTerm = "";
    private _searchTimer: number | undefined;
    private _searchRequestId = 0;
    private _isSearching = false;
    private _isDisabled = false;
    private _value = "";
    private readonly _localHarnessUsers: UserOption[] = [
        {
            id: "11111111-1111-1111-1111-111111111111",
            name: "Nisha Rani",
            email: "nisha.rani@example.com"
        },
        {
            id: "22222222-2222-2222-2222-222222222222",
            name: "System Administrator",
            email: "admin@example.com"
        },
        {
            id: "33333333-3333-3333-3333-333333333333",
            name: "Test User",
            email: "test.user@example.com"
        }
    ];

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void,
        state: ComponentFramework.Dictionary,
        container: HTMLDivElement
    ): void {

        this._container = container;
        this._notifyOutputChanged = notifyOutputChanged;
        this._context = context;
    }

    public updateView(context: ComponentFramework.Context<IInputs>): void {

        this._context = context;
        this._isDisabled = context.mode.isControlDisabled;

        const nextValue = context.parameters.sampleProperty.raw || "";

        if (nextValue !== this._value) {

            this._value = nextValue;
            this.syncSelectedUsersFromValue(nextValue);
        }

        this.render();
        this.loadSelectedUserNames();
    }

    public getOutputs(): IOutputs {

        return {
            sampleProperty: this._value
        };
    }

    public destroy(): void {

        if (this._searchTimer !== undefined) {

            window.clearTimeout(this._searchTimer);
        }
    }

    private render(): void {

        this._container.innerHTML = "";

        const wrapper = document.createElement("div");

        wrapper.style.fontFamily = "Segoe UI, Arial, sans-serif";
        wrapper.style.width = "100%";

        const picker = document.createElement("div");

        picker.style.border = "1px solid #8a8886";
        picker.style.borderRadius = "4px";
        picker.style.boxSizing = "border-box";
        picker.style.display = "flex";
        picker.style.flexWrap = "wrap";
        picker.style.gap = "6px";
        picker.style.minHeight = "38px";
        picker.style.padding = "4px";
        picker.style.width = "100%";

        if (this._isDisabled) {

            picker.style.backgroundColor = "#f3f2f1";
        }

        this._selectedUsers.forEach((user) => {

            picker.appendChild(this.createUserChip(user));
        });

        const input = document.createElement("input");

        input.type = "text";
        input.placeholder = this._selectedUsers.size === 0 ? "Search users" : "";
        input.value = this._searchTerm;
        input.disabled = this._isDisabled;
        input.setAttribute("aria-label", "Search users");
        input.style.border = "0";
        input.style.flex = "1 1 160px";
        input.style.font = "inherit";
        input.style.minHeight = "28px";
        input.style.minWidth = "140px";
        input.style.outline = "0";

        input.addEventListener("input", (event) => {

            this._searchTerm = (event.target as HTMLInputElement).value;
            this.queueUserSearch();
        });

        input.addEventListener("keydown", (event) => {

            if (event.key === "Backspace" && this._searchTerm === "" && this._selectedUsers.size > 0) {

                const lastSelectedId = Array.from(this._selectedUsers.keys()).pop();

                if (lastSelectedId !== undefined) {

                    this.removeUser(lastSelectedId);
                }
            }

            if (event.key === "Escape") {

                this._searchTerm = "";
                this._searchResults = [];
                this.render();
            }
        });

        picker.appendChild(input);
        wrapper.appendChild(picker);

        if (this._searchTerm.trim().length > 0) {

            wrapper.appendChild(this.createResultsList());
        }

        this._container.appendChild(wrapper);
    }

    private createUserChip(user: UserOption): HTMLSpanElement {

        const chip = document.createElement("span");

        chip.title = user.email || user.id;
        chip.style.alignItems = "center";
        chip.style.background = "#e5f1fb";
        chip.style.border = "1px solid #c7e0f4";
        chip.style.borderRadius = "16px";
        chip.style.color = "#323130";
        chip.style.display = "inline-flex";
        chip.style.gap = "4px";
        chip.style.lineHeight = "20px";
        chip.style.maxWidth = "100%";
        chip.style.padding = "3px 7px";

        const label = document.createElement("span");

        label.innerText = user.name;
        label.style.overflow = "hidden";
        label.style.textOverflow = "ellipsis";
        label.style.whiteSpace = "nowrap";

        chip.appendChild(label);

        if (!this._isDisabled) {

            const removeButton = document.createElement("button");

            removeButton.type = "button";
            removeButton.innerText = "x";
            removeButton.title = `Remove ${user.name}`;
            removeButton.style.background = "transparent";
            removeButton.style.border = "0";
            removeButton.style.color = "#605e5c";
            removeButton.style.cursor = "pointer";
            removeButton.style.font = "inherit";
            removeButton.style.height = "20px";
            removeButton.style.lineHeight = "18px";
            removeButton.style.padding = "0 2px";

            removeButton.addEventListener("click", () => {

                this.removeUser(user.id);
            });

            chip.appendChild(removeButton);
        }

        return chip;
    }

    private createResultsList(): HTMLDivElement {

        const list = document.createElement("div");

        list.style.background = "white";
        list.style.border = "1px solid #8a8886";
        list.style.borderRadius = "4px";
        list.style.boxShadow = "0 4px 8px rgba(0, 0, 0, 0.14)";
        list.style.boxSizing = "border-box";
        list.style.marginTop = "4px";
        list.style.maxHeight = "220px";
        list.style.overflowY = "auto";
        list.style.width = "100%";

        if (this._isSearching) {

            list.appendChild(this.createResultMessage("Searching..."));
            return list;
        }

        if (this._searchTerm.trim().length < 2) {

            list.appendChild(this.createResultMessage("Type at least 2 characters"));
            return list;
        }

        if (this._searchResults.length === 0) {

            list.appendChild(this.createResultMessage("No users found"));
            return list;
        }

        this._searchResults.forEach((user) => {

            const option = document.createElement("button");

            option.type = "button";
            option.style.background = "white";
            option.style.border = "0";
            option.style.borderBottom = "1px solid #edebe9";
            option.style.boxSizing = "border-box";
            option.style.cursor = "pointer";
            option.style.display = "block";
            option.style.padding = "8px 10px";
            option.style.textAlign = "left";
            option.style.width = "100%";

            option.addEventListener("mouseenter", () => {

                option.style.background = "#f3f2f1";
            });

            option.addEventListener("mouseleave", () => {

                option.style.background = "white";
            });

            option.addEventListener("click", () => {

                this.addUser(user);
            });

            const name = document.createElement("div");

            name.innerText = user.name;
            name.style.color = "#323130";
            name.style.fontWeight = "600";

            const email = document.createElement("div");

            email.innerText = user.email;
            email.style.color = "#605e5c";
            email.style.fontSize = "12px";
            email.style.marginTop = "2px";

            option.appendChild(name);

            if (user.email !== "") {

                option.appendChild(email);
            }

            list.appendChild(option);
        });

        return list;
    }

    private createResultMessage(message: string): HTMLDivElement {

        const item = document.createElement("div");

        item.innerText = message;
        item.style.color = "#605e5c";
        item.style.padding = "8px 10px";

        return item;
    }

    private queueUserSearch(): void {

        if (this._searchTimer !== undefined) {

            window.clearTimeout(this._searchTimer);
        }

        this._searchTimer = window.setTimeout(() => {

            void this.searchUsers();
        }, 250);
    }

    private async searchUsers(): Promise<void> {

        const term = this._searchTerm.trim();
        const requestId = ++this._searchRequestId;

        if (term.length < 2) {

            this._isSearching = false;
            this._searchResults = [];
            this.render();
            return;
        }

        if (this.isLocalHarness()) {

            const normalizedTerm = term.toLowerCase();

            this._isSearching = false;
            this._searchResults = this._localHarnessUsers.filter((user) => {

                return !this.hasSelectedUser(user) &&
                    (user.name.toLowerCase().includes(normalizedTerm) || user.email.toLowerCase().includes(normalizedTerm));
            });
            this.render();
            return;
        }

        this._isSearching = true;
        this.render();

        try {

            const escapedTerm = this.escapeODataString(term);
            const query = [
                "?$select=systemuserid,fullname,internalemailaddress",
                `&$filter=(startswith(fullname,'${escapedTerm}') or startswith(internalemailaddress,'${escapedTerm}')) and isdisabled eq false`,
                "&$orderby=fullname asc",
                "&$top=10"
            ].join("");
            const response = await this._context.webAPI.retrieveMultipleRecords("systemuser", query);

            if (requestId !== this._searchRequestId) {

                return;
            }

            this._searchResults = response.entities
                .map((entity) => this.mapSystemUser(entity))
                .filter((user) => !this.hasSelectedUser(user));
        } catch {

            this._searchResults = [];
        } finally {

            if (requestId === this._searchRequestId) {

                this._isSearching = false;
                this.render();
            }
        }
    }

    private async loadSelectedUserNames(): Promise<void> {

        if (this.isLocalHarness()) {

            this.loadLocalHarnessUserNames();
            return;
        }

        const usersToLoad = Array.from(this._selectedUsers.values()).filter((user) => user.name === user.id);

        await Promise.all(usersToLoad.map(async (user) => {

            try {

                const entity = await this._context.webAPI.retrieveRecord("systemuser", user.id, "?$select=fullname,internalemailaddress");
                const loadedUser = this.mapSystemUser({
                    ...entity,
                    systemuserid: user.id
                });

                this._selectedUsers.set(user.id, loadedUser);
            } catch {

                this._selectedUsers.set(user.id, user);
            }
        }));

        if (usersToLoad.length > 0) {

            this.render();
        }
    }

    private addUser(user: UserOption): void {

        this._selectedUsers.set(user.id, user);
        this._searchTerm = "";
        this._searchResults = [];
        this.updateValueFromSelectedUsers();
    }

    private removeUser(id: string): void {

        this._selectedUsers.delete(id);
        this.updateValueFromSelectedUsers();
    }

    private updateValueFromSelectedUsers(): void {

        this._value = Array.from(this._selectedUsers.values())
            .map((user) => user.name)
            .join(", ");
        this._notifyOutputChanged();
        this.render();
    }

    private syncSelectedUsersFromValue(value: string): void {

        const ids = value
            .split(",")
            .map((item) => item.trim())
            .filter((item) => item !== "");
        const nextSelectedUsers = new Map<string, UserOption>();

        ids.forEach((storedValue) => {

            const id = this.isGuid(storedValue) ? this.normalizeGuid(storedValue) : `name:${storedValue.toLowerCase()}`;

            nextSelectedUsers.set(id, this._selectedUsers.get(id) || this.getLocalHarnessUser(id) || {
                id,
                name: storedValue,
                email: ""
            });
        });

        this._selectedUsers = nextSelectedUsers;
    }

    private mapSystemUser(entity: ComponentFramework.WebApi.Entity): UserOption {

        const id = this.normalizeGuid(entity.systemuserid as string);
        const name = (entity.fullname as string) || id;
        const email = (entity.internalemailaddress as string) || "";

        return {
            id,
            name,
            email
        };
    }

    private normalizeGuid(id: string): string {

        return id.replace(/[{}]/g, "").trim().toLowerCase();
    }

    private escapeODataString(value: string): string {

        return value.replace(/'/g, "''");
    }

    private loadLocalHarnessUserNames(): void {

        let shouldRender = false;

        this._selectedUsers.forEach((user, id) => {

            const localUser = this.getLocalHarnessUser(id);

            if (localUser !== undefined && user.name === user.id) {

                this._selectedUsers.set(id, localUser);
                shouldRender = true;
            }
        });

        if (shouldRender) {

            this.render();
        }
    }

    private getLocalHarnessUser(id: string): UserOption | undefined {

        const normalizedId = this.normalizeGuid(id);

        return this._localHarnessUsers.find((user) => user.id === normalizedId);
    }

    private hasSelectedUser(user: UserOption): boolean {

        const normalizedName = user.name.toLowerCase();

        return this._selectedUsers.has(user.id) ||
            Array.from(this._selectedUsers.values()).some((selectedUser) => selectedUser.name.toLowerCase() === normalizedName);
    }

    private isGuid(value: string): boolean {

        return /^[{]?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[}]?$/i.test(value.trim());
    }

    private isLocalHarness(): boolean {

        return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    }
}
